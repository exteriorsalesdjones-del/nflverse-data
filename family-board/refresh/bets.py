"""Player props and the props check for the Lines > Props page and the bet slip  (Dec 2026)

Writes data/bets.json from files the refresh already has; no extra feed requests:
  props     this week's main Over/Under player props (odds_feed_history.json "props", FanDuel and DraftKings merged:
            one row per game, player, stat and line, with the better price on each side), each with
              f      the no-margin chance of the Over at that number, from the sharp books and exchanges (fn of them)
              rb/rl/rf  the sharpest book's own main line and its no-margin Over chance there
              model  the app's stat projection (dfs.json) turned into a chance of the Over. UNTESTED against prices:
                     the first check (Week 12) found it worse than a coin flip; the page labels it that way.
  archive   every prop row shown so far (all weeks), with the chances it showed before kickoff, so it can be graded
  stats     final box-score numbers for the players in the archive (nflverse weekly player stats), so saved prop legs
            settle in the app
  checks    props: archive graded against final stats (log loss of sharp chance, model chance and a coin flip, with a
            90% interval from resampling games, and flat bets where the model beat the price by 5+ points)
            lines: summary of research/line_chances_results.json (closing no-margin chances against baselines)

Before running, fetch the published data/bets.json into artifact/data/ (the archive lives there). Without it the run
starts a new archive from this week only and says so.

  python3 refresh/bets.py            (after build_data.py and odds_feed.py; publish data/bets.json with the others)
"""
from __future__ import annotations

import json
import math
import os
import random
import re
import sys
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
CACHE = Path(os.environ.get("FB_CACHE", ROOT / ".data" / "cache"))
OUT = Path(os.environ.get("FB_OUT", ROOT / "artifact" / "data"))
ET = ZoneInfo("America/New_York")
STATS = ["rec", "rec_yds", "rush_yds", "rush_att", "pass_yds", "pass_att", "pass_cmp", "pass_td"]
NFLVERSE = {"rec": "receptions", "rec_yds": "receiving_yards", "rush_yds": "rushing_yards", "rush_att": "carries",
            "pass_yds": "passing_yards", "pass_att": "attempts", "pass_cmp": "completions", "pass_td": "passing_tds"}
# spread of each yardage / attempt stat around its projection (coefficient of variation, research/dfs_model.py)
CV = {"rec_yds": 0.714, "rush_yds": 0.645, "pass_yds": 0.305, "rush_att": 0.32, "pass_att": 0.2, "pass_cmp": 0.22}
CMP_RATE = 0.64           # completions per attempt when only attempts are projected
EDGE_PTS = 0.05           # "model beats the price by 5+ points" in the check's flat-bet line
THIN_GAMES = 30           # below this many graded games the check is labelled a first look


# ---------- chances ----------
def gamma_sf(x: float, mean: float, cv: float) -> float:
    """P(X > x) for a gamma with this mean and coefficient of variation."""
    if not mean or mean <= 0:
        return 0.0
    k = 1 / cv ** 2; th = mean / k; z = x / th
    if z <= 0:
        return 1.0
    s, term, n = 0.0, 1.0 / k, 0
    while n < 1000:
        s += term; n += 1; term *= z / (k + n)
        if term < 1e-12 * s:
            break
    lower = math.exp(-z + k * math.log(z) - math.lgamma(k)) * s
    return max(0.0, min(1.0, 1 - lower))


def pois_sf(x: float, lam: float) -> float:
    """P(X > x) for a Poisson count and a half-point line."""
    if lam is None or lam <= 0:
        return 0.0
    k = math.floor(x)
    return max(0.0, min(1.0, 1 - sum(math.exp(-lam) * lam ** i / math.factorial(i) for i in range(k + 1))))


def model_mean(pl: dict, stat: str):
    c, o = pl.get("c") or {}, pl.get("opp") or {}
    if stat in ("rec", "rec_yds", "rush_yds", "pass_yds", "pass_td"):
        return c.get(stat)
    if stat == "rush_att":
        return o.get("car")
    if stat == "pass_att":
        return o.get("att")
    if stat == "pass_cmp":
        return o.get("att") * CMP_RATE if o.get("att") else None
    return None


def model_chance(pl: dict | None, stat: str, line: float):
    m = model_mean(pl or {}, stat)
    if m is None:
        return None
    p = pois_sf(line, m) if stat in ("rec", "pass_td") else gamma_sf(line, m, CV[stat])
    return round(p, 4)


def imp(a) -> float:
    return 100 / (a + 100) if a > 0 else -a / (-a + 100)


def dec(a) -> float:
    return 1 + (a / 100 if a > 0 else 100 / -a)


# ---------- names ----------
def norm(name: str) -> str:
    s = unicodedata.normalize("NFKD", str(name or "")).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"[.'\-]", "", s)
    s = re.sub(r"\b(jr|sr|ii|iii|iv|v)\b", "", s)
    return re.sub(r"\s+", " ", s).strip()


def kicked_off(game: dict | None, now: datetime) -> bool:
    if not game or not game.get("kickoff_et"):
        return False
    return datetime.fromisoformat(game["kickoff_et"]).replace(tzinfo=ET) <= now


def load_json(p: Path, default=None):
    try:
        return json.loads(p.read_text())
    except (OSError, ValueError):
        return default


def load_stats(path: Path | None = None):
    """{(game_id, player_id): {stat: value}} and {(game_id, normalized name): player_id} from nflverse weekly stats."""
    import pandas as pd
    p = path
    if p is None:
        for cand in (CACHE / "stats_player_week_2026.parquet", CACHE / "stats_player_week_2026.csv"):
            if cand.exists():
                p = cand; break
    if p is None or not Path(p).exists():  # nothing on hand
        return {}, {}, None
    df = pd.read_csv(p, low_memory=False) if str(p).endswith(".csv") else pd.read_parquet(p)
    if "season_type" in df.columns:
        df = df[df.season_type == "REG"]
    if "game_id" not in df.columns:
        return {}, {}, None
    out, names = {}, {}
    for r in df.itertuples(index=False):
        d = r._asdict(); g, pid = d.get("game_id"), d.get("player_id")
        if not isinstance(g, str) or not isinstance(pid, str):
            continue
        out[(g, pid)] = {s: (float(d.get(c)) if d.get(c) == d.get(c) and d.get(c) is not None else 0.0) for s, c in NFLVERSE.items()}
        names[(g, norm(d.get("player_display_name") or d.get("player_name")))] = pid
    last_week = int(df.week.max()) if "week" in df.columns and len(df) else None
    return out, names, last_week


# ---------- this week's props ----------
def prop_key(g: str, fid: str, stat: str, line: float) -> str:
    return f"{g}|{fid}|{stat}|{line:g}"


def merge_props(rows: list[dict], week, dfs_players: dict, games: dict) -> list[dict]:
    """One row per game, player, stat and line, with the better price on each side across FanDuel and DraftKings."""
    by_name = {(p.get("g"), norm(p.get("n"))): gid for gid, p in (dfs_players or {}).items()}
    out = {}
    for r in rows:
        if r.get("w") != week or r.get("l") is None:
            continue
        gid = r.get("id") or by_name.get((r["g"], norm(r.get("p"))))
        k = prop_key(r["g"], r["fid"], r["s"], r["l"])
        o = out.get(k)
        if o is None:
            pl = (dfs_players or {}).get(gid) or {}
            o = out[k] = {"k": k, "g": r["g"], "fid": r["fid"], "id": gid, "p": r.get("p"), "t": pl.get("t"), "pos": pl.get("p"),
                          "s": r["s"], "l": r["l"], "over": None, "under": None, "f": None, "fn": 0, "rb": None, "rl": None, "rf": None,
                          "model": None, "at": r.get("at")}
        for side, a in (("over", r.get("o")), ("under", r.get("u"))):
            if a is None:
                continue
            cur = o[side]
            if cur is None or dec(a) > dec(cur["a"]):
                o[side] = {"a": a, "b": r["b"]}
        if r.get("f") is not None and (r.get("fn") or 0) >= o["fn"]:
            o["f"], o["fn"] = r["f"], r.get("fn") or 0
        if r.get("rf") is not None and o["rf"] is None:
            o["rb"], o["rl"], o["rf"] = r.get("rb"), r.get("rl"), r["rf"]
        if (r.get("at") or "") > (o["at"] or ""):
            o["at"] = r["at"]
    return sorted(out.values(), key=lambda o: (games.get(o["g"], {}).get("kickoff_et") or "", o["g"], o["p"] or "", STATS.index(o["s"]) if o["s"] in STATS else 9, o["l"]))


def sharp_over(r: dict):
    """The no-margin Over chance the page shows first: the sharp book's own chance when it uses the same number,
    otherwise the reference books' chance at this number."""
    if r.get("rf") is not None and r.get("rl") == r.get("l"):
        return r["rf"]
    return r.get("f")


# ---------- the check ----------
def ll(y: int, p: float) -> float:
    p = min(max(p, 1e-4), 1 - 1e-4)
    return -(y * math.log(p) + (1 - y) * math.log(1 - p))


def boot(diffs: list[tuple[str, float]], B: int = 3000, seed: int = 1201):
    """90% interval of the mean difference, resampling games."""
    games = {}
    for g, d in diffs:
        games.setdefault(g, []).append(d)
    keys = sorted(games)
    if len(keys) < 2:
        return None
    rng = random.Random(seed); means = []
    for _ in range(B):
        s = n = 0
        for g in (rng.choice(keys) for _ in keys):
            s += sum(games[g]); n += len(games[g])
        means.append(s / n)
    means.sort()
    return [round(means[int(0.05 * B)] * 1000, 1), round(means[int(0.95 * B) - 1] * 1000, 1)]


def props_check(archive: dict, stats: dict, games: dict) -> dict:
    graded = []
    for r in archive.values():
        g = games.get(r["g"])
        if not g or g.get("status") != "final" or not r.get("id"):
            continue
        st = stats.get(r["g"], {}).get(r["id"])
        if st is None or r["s"] not in STATS:
            continue
        v = st[STATS.index(r["s"])]
        if v == r["l"] or r.get("sharp") is None:
            continue
        graded.append({**r, "y": int(v > r["l"])})
    res = {"n": len(graded), "games": len({r["g"] for r in graded}), "weeks": sorted({r["w"] for r in graded})}
    if not graded:
        return res
    res["over_rate"] = round(sum(r["y"] for r in graded) / len(graded), 3)
    res["thin"] = res["games"] < THIN_GAMES
    both = [r for r in graded if r.get("model") is not None]
    res["n_with_model"] = len(both)
    res["log_loss"] = {"sharp": round(sum(ll(r["y"], r["sharp"]) for r in graded) / len(graded), 4),
                       "coin": round(math.log(2), 4)}
    res["sharp_vs_coin"] = {"gain_x1000": round((math.log(2) - res["log_loss"]["sharp"]) * 1000, 1),
                            "ci90_x1000": boot([(r["g"], math.log(2) - ll(r["y"], r["sharp"])) for r in graded])}
    if both:
        res["log_loss"]["model"] = round(sum(ll(r["y"], r["model"]) for r in both) / len(both), 4)
        res["model_vs_coin"] = {"gain_x1000": round((math.log(2) - res["log_loss"]["model"]) * 1000, 1),
                                "ci90_x1000": boot([(r["g"], math.log(2) - ll(r["y"], r["model"])) for r in both])}
        dd = [(r["g"], ll(r["y"], r["sharp"]) - ll(r["y"], r["model"])) for r in both]
        res["model_vs_sharp"] = {"gain_x1000": round(sum(d for _, d in dd) / len(dd) * 1000, 1), "ci90_x1000": boot(dd)}
        bets = []
        for r in both:
            for side, a, pm in (("over", r.get("o"), r["model"]), ("under", r.get("u"), 1 - r["model"])):
                if a is None or pm - imp(a) < EDGE_PTS:
                    continue
                bets.append(dec(a) - 1 if (r["y"] == 1) == (side == "over") else -1.0)
        res["model_edge_flat_bets"] = {"n": len(bets), "units": round(sum(bets), 2), "roi": round(sum(bets) / len(bets), 3) if bets else None}
    return res


def lines_check() -> dict | None:
    d = load_json(ROOT / "research" / "line_chances_results.json")
    if not d:
        return None
    out = {}
    for period in ("development_2023_2025", "holdout_2026"):
        p = d.get(period) or {}
        out[period] = {m: {"n": v.get("n"), "log_loss": v.get("log_loss"),
                           "baselines": {k: {"gain_x1000": b.get("gain_x1000"), "ci90_x1000": b.get("ci90_x1000")} for k, b in (v.get("baselines") or {}).items()}}
                       for m, v in p.items() if isinstance(v, dict) and "baselines" in v}
    return out


# ---------- build ----------
def build(out_dir: Path = OUT, stats_path: Path | None = None, now: datetime | None = None) -> dict:
    now = now or datetime.now(timezone.utc)
    hist = load_json(out_dir / "odds_feed_history.json", {}) or {}
    slate = load_json(out_dir / "slate.json", {}) or {}
    games = {g["game_id"]: g for g in (load_json(out_dir / "games.json", []) or [])}
    dfs = load_json(out_dir / "dfs.json", {}) or {}
    prev = load_json(out_dir / "bets.json")
    week = slate.get("week")
    notes = []
    if prev is None:
        notes.append("bets.json was not fetched: the props archive starts again from this week.")
    dfs_players = dfs.get("players") or {}
    dfs_week = dfs.get("week")

    props = merge_props(hist.get("props") or [], week, dfs_players if dfs_week == week else {}, games)
    archive = dict((prev or {}).get("archive") or {})
    for r in props:
        started = kicked_off(games.get(r["g"]), now)
        old = archive.get(r["k"])
        pl = dfs_players.get(r["id"]) if r.get("id") and dfs_week == week else None
        if started and old is not None:
            r["model"] = old.get("model")       # keep the chance it showed before kickoff
        elif pl and pl.get("g") == r["g"]:
            r["model"] = model_chance(pl, r["s"], r["l"])
        best = {"o": (r["over"] or {}).get("a"), "u": (r["under"] or {}).get("a")}
        if not (started and old is not None):
            archive[r["k"]] = {"w": week, "g": r["g"], "id": r["id"], "p": r["p"], "s": r["s"], "l": r["l"],
                               "sharp": sharp_over(r), "model": r["model"], **best}

    stat_rows, by_name, last_week = load_stats(stats_path)
    stats = {}
    if not stat_rows:   # e.g. an odds-only run: keep the stats already published
        stats = {g: dict(v) for g, v in ((prev or {}).get("stats") or {}).items()}
        notes.append("Weekly player stats not on hand: kept the stats already published.")
    for k, r in archive.items():
        g = games.get(r["g"])
        if not g or g.get("status") != "final":
            continue
        pid = r.get("id") or by_name.get((r["g"], norm(r.get("p"))))
        if pid and not r.get("id"):
            r["id"] = pid
        st = stat_rows.get((r["g"], pid)) if pid else None
        if st is not None:
            stats.setdefault(r["g"], {})[pid] = [st[s] for s in STATS]

    doc = {"generated_at": now.isoformat(timespec="seconds"), "week": week, "stat_keys": STATS,
           "stats_through_week": last_week, "props": props, "archive": archive, "stats": stats,
           "checks": {"props": props_check(archive, stats, games), "lines": lines_check()}, "notes": notes,
           "model_note": "Model chance: the app's stat projection turned into a chance of the Over. Untested against prices "
                         "until enough weeks are graded; see checks.props."}
    return doc


def main(argv: list[str]) -> int:
    try:
        doc = build()
    except Exception as e:  # never break the refresh: the previous bets.json stays published
        print(f"bets FAILED (previous file kept): {type(e).__name__}: {e}")
        return 0
    f = OUT / "bets.json"; tmp = OUT / "bets.json.tmp"
    tmp.write_text(json.dumps(doc, separators=(",", ":"))); tmp.replace(f)
    c = doc["checks"]["props"]
    print(f"bets: week {doc['week']}, {len(doc['props'])} props, archive {len(doc['archive'])}, graded {c.get('n', 0)} in {c.get('games', 0)} games"
          + ("; " + " ".join(doc["notes"]) if doc["notes"] else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
