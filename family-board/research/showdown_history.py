"""Every regular-season game 2021-2026 written out as a single-game slate, for research/showdown_rules.js
(research; nothing in the app uses it).

Players: everyone the app's model would have projected for the game (quarterback, backs, receivers, tight ends,
defense, kicker), with the projection and ceiling made from earlier games only and the DraftKings points he then
scored. Salaries are STAND-INS: DraftKings' real single-game prices are only on hand for Week 12 2026, so each
position's price is the straight line that fits those real prices against our projection, plus random noise of the
size left over in that fit (so some players are too cheap or too dear, as on a real slate), rounded to $200.

  PROP_CACHE=<research cache> python3 research/showdown_history.py <dfs_archive.json> <out.json>
"""
import json, sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import game_scripts as G  # noqa: E402

GROUP = {"QB": "QB", "RB": "FLEX", "WR": "FLEX", "TE": "FLEX", "K": "K", "DST": "DST"}


def price_fit(archive: dict) -> dict:
    """salary = a + b x projection per position group, with the leftover spread, from the real archived single-game slates."""
    rows = {}
    for wk in archive["weeks"].values():
        idx = {(("DST|" + v[1]) if v[2] == "DST" else (v[0] + "|" + v[1])): v for v in wk["players"].values()}
        gids = {(g["away"], g["home"]) for g in wk["games"].values()}
        for s in archive["slates"].values():
            if s["format"] != "showdown":
                continue
            for p in s["players"]:
                v = idx.get(("DST|" + p[2]) if p[1] == "DST" else (p[0] + "|" + p[2]))
                if v and v[4] is not None and any(p[2] in g for g in gids):
                    rows.setdefault(GROUP[p[1]], set()).add((p[0], p[2], float(v[4]), float(p[3])))
    fit = {}
    for g, r in rows.items():
        x = np.array([t[2] for t in r]); y = np.array([t[3] for t in r]); b, a = np.polyfit(x, y, 1); res = y - (a + b * x)
        fit[g] = {"a": round(float(a), 1), "b": round(float(b), 1), "sd": round(float(res.std()), 1), "n": len(r), "r2": round(float(1 - res.var() / y.var()), 3)}
    return fit


def main(archive_f, out_f):
    fit = price_fit(json.loads(Path(archive_f).read_text())); a, games = G.load(deep=True)
    rng = np.random.default_rng(20261201); g = a.pos.map(GROUP)
    base = g.map(lambda k: fit[k]["a"]).values + g.map(lambda k: fit[k]["b"]).values * a.proj.values + rng.normal(0, 1, len(a)) * g.map(lambda k: fit[k]["sd"]).values
    a["salary"] = (np.clip(base, 200, 12800) / 200).round().astype(int) * 200
    gm = games.set_index("game_id"); out = []
    for gid, x in a.groupby("game_id", sort=True):
        r = gm.loc[gid]
        if len(x.team.unique()) != 2 or r.home_score != r.home_score:
            continue
        out.append({"id": gid, "season": int(r.season), "week": int(r.week), "away": r.away_team, "home": r.home_team, "away_score": int(r.away_score), "home_score": int(r.home_score),
                    "home_spread": None if r.spread_line != r.spread_line else float(r.spread_line), "total": None if r.total_line != r.total_line else float(r.total_line),
                    "players": [[t.name, t.team, t.pos, t.role, round(float(t.proj), 2), None if t.ceil != t.ceil else round(float(t.ceil), 2), round(float(t.act), 2), int(t.salary), bool(t.deep)] for t in x.itertuples()]})
    Path(out_f).write_text(json.dumps({"price_fit": fit, "cols": ["name", "team", "pos", "role", "proj", "ceil", "act", "salary", "deep"], "games": out}, separators=(",", ":")))
    n = [len(o["players"]) for o in out]
    print("price fit:", json.dumps(fit)); print(len(out), "games |", "players per game: median", int(np.median(n)), "min", min(n), "max", max(n), "| seasons", sorted({o["season"] for o in out}))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
