"""Sportsbook prop lines -> a fantasy projection, to compare with the app's own (research; nothing in the app uses it).

Input: the main prop lines the feed step archives (odds_feed_history.json "props": line, both prices, and the sharp
books' fair chance of the Over) and this week's Anytime TD prices (odds_feed.json), plus the app's projections
(dfs.json). No feed request is made here.

Method (a line is a 50/50-ish point, not an average, so it is not used as one):
  1. the chance of the Over with the book's margin removed: the sharp books' fair chance at that number when the
     archive has it, otherwise the book's own two prices with the margin removed;
  2. the average that makes that chance come out right: yardage as a gamma curve with the spread measured in
     research/dfs_model.py (rec 0.71, rush 0.65, pass 0.31), catches and passing TDs as counts (Poisson), attempts and
     completions as a gamma with a small spread;
  3. touchdowns: expected TDs = -ln(1 - fair chance of scoring);
  4. a player's fantasy points = the prop-implied stats where a line exists + the app's own number for the rest.

  python3 research/props_to_proj.py <odds_feed_history.json> <odds_feed.json> <dfs.json> [weekly stats parquet]
"""
import json, math, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "refresh"))
import dfs as D  # noqa: E402

CV = {"rec_yds": 0.714, "rush_yds": 0.645, "pass_yds": 0.305, "rush_att": 0.32, "pass_att": 0.2, "pass_cmp": 0.22}
COMP = {"rec": "rec", "rec_yds": "rec_yds", "rush_yds": "rush_yds", "pass_yds": "pass_yds", "pass_td": "pass_td"}     # prop stat -> projection component


def prob(american):
    return 100 / (american + 100) if american > 0 else -american / (-american + 100)


def devig_over(o, u):
    a, b = prob(o), prob(u); lo, hi = 1.0, 4.0
    for _ in range(60):
        k = (lo + hi) / 2
        lo, hi = (k, hi) if a ** k + b ** k > 1 else (lo, k)
    return a ** k


def p_over_gamma(mean, line, cv):
    k = 1 / cv ** 2; z = ((line / max(mean, 1e-6)) ** (1 / 3) - (1 - 1 / (9 * k))) / math.sqrt(1 / (9 * k))
    return 0.5 * (1 - math.erf(z / math.sqrt(2)))


def p_over_poisson(mean, line):
    need = math.floor(line) + 1; c = sum(math.exp(-mean) * mean ** i / math.factorial(i) for i in range(need))
    return 1 - c


def mean_from_line(stat, line, p):
    """The average that gives chance p of going over the line."""
    f = (lambda m: p_over_poisson(m, line)) if stat in ("rec", "pass_td") else (lambda m: p_over_gamma(m, line, CV[stat]))
    lo, hi = 0.01, max(line * 4, 10)
    for _ in range(60):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if f(mid) < p else (lo, mid)
    return (lo + hi) / 2


def main(hist_f, odds_f, dfs_f, stats_f=None):
    hist = json.loads(Path(hist_f).read_text()); odds = json.loads(Path(odds_f).read_text()); proj = json.loads(Path(dfs_f).read_text())
    week = proj["week"]; pl = proj["players"]; by_name = {}
    for pid, v in pl.items():
        by_name.setdefault(D.norm_name(v["n"]), []).append(pid)
    implied = {}       # pid -> {stat: [means]}
    used = 0
    for r in hist.get("props", []):
        if r.get("w") != week:
            continue
        pid = r.get("id") or (by_name.get(D.norm_name(r["p"])) or [None])[0]
        if pid not in pl:
            continue
        p = r["f"] if r.get("f") is not None else devig_over(r["o"], r["u"])
        if not 0.03 < p < 0.97:
            continue
        implied.setdefault(pid, {}).setdefault(r["s"], []).append(mean_from_line(r["s"], r["l"], p)); used += 1
    td = {}
    for r in odds.get("rows", []):
        if r.get("market") == "anytime_td" and r.get("gsis_id") in pl:
            p = r.get("fair_p") or prob(r["american"]) * 0.92      # no two-sided price: shade the one-sided price for the margin
            td.setdefault(r["gsis_id"], []).append(-math.log(1 - min(p, 0.95)))
    rows = []
    for pid, st in implied.items():
        v = pl[pid]; c = dict(v["c"]); app = D.points({k: c.get(k, 0) for k in D.COMPONENTS}, "dk"); from_props = []
        for s, ms in st.items():
            if s in COMP:
                c[COMP[s]] = sum(ms) / len(ms); from_props.append(s)
        if pid in td and v["p"] != "QB":
            lam = sum(td[pid]) / len(td[pid]); tot = (v["c"].get("rush_td") or 0) + (v["c"].get("rec_td") or 0)
            if tot > 0:
                c["rush_td"] = (v["c"].get("rush_td") or 0) * lam / tot; c["rec_td"] = (v["c"].get("rec_td") or 0) * lam / tot; from_props.append("td")
        rows.append({"pid": pid, "name": v["n"], "pos": v["p"], "team": v["t"], "game": v["g"], "app": round(app, 2), "props": round(D.points({k: c.get(k, 0) for k in D.COMPONENTS}, "dk"), 2), "from_props": sorted(from_props),
                     "stats": {s: round(sum(ms) / len(ms), 2) for s, ms in st.items()}, "app_stats": {COMP[s]: v["c"].get(COMP[s]) for s in st if s in COMP}})
    out = {"week": week, "lines_used": used, "players": len(rows), "rows": rows}
    n = len(rows)
    if n >= 5:
        import numpy as np
        a = np.array([r["app"] for r in rows]); b = np.array([r["props"] for r in rows])
        out["compare"] = {"correlation": round(float(np.corrcoef(a, b)[0, 1]), 3), "avg_app": round(float(a.mean()), 2), "avg_props": round(float(b.mean()), 2), "avg_abs_gap": round(float(np.abs(a - b).mean()), 2)}
        print(f"week {week}: {n} players with prop lines ({used} lines) | app avg {a.mean():.2f}, prop-implied avg {b.mean():.2f}, correlation {np.corrcoef(a, b)[0, 1]:.3f}, typical gap {np.abs(a - b).mean():.2f} points")
        for pos in ("QB", "RB", "WR", "TE"):
            x = [r for r in rows if r["pos"] == pos]
            if x:
                print(f"   {pos}: {len(x)} players | app {np.mean([r['app'] for r in x]):.1f} vs props {np.mean([r['props'] for r in x]):.1f}")
        g = sorted(rows, key=lambda r: r["props"] - r["app"])
        print("   props much higher than the app:", [(r["name"], r["pos"], r["app"], r["props"]) for r in g[-5:]])
        print("   props much lower than the app:", [(r["name"], r["pos"], r["app"], r["props"]) for r in g[:5]])
        # stat-level: are the app's yardage / catch numbers systematically off against the market?
        for s, comp in COMP.items():
            pairs = [(r["app_stats"].get(comp), r["stats"][s]) for r in rows if s in r["stats"] and r["app_stats"].get(comp) is not None]
            if len(pairs) >= 5:
                x, y = np.array(pairs).T; print(f"   {s}: {len(pairs)} players | app {x.mean():.2f} vs market {y.mean():.2f} | correlation {np.corrcoef(x, y)[0, 1]:.3f}")
    if stats_f:      # results, when they have been posted
        import numpy as np, pandas as pd
        w = pd.read_parquet(stats_f); w = w[(w.season_type == "REG") & (w.week == week)]
        act = {}
        for r in w.itertuples():
            line = {"pass_yds": r.passing_yards, "pass_td": r.passing_tds, "ints": r.passing_interceptions, "rush_yds": r.rushing_yards, "rush_td": r.rushing_tds, "rec": r.receptions, "rec_yds": r.receiving_yards, "rec_td": r.receiving_tds,
                    "fum": (r.rushing_fumbles_lost or 0) + (r.receiving_fumbles_lost or 0) + (r.sack_fumbles_lost or 0), "two": (r.passing_2pt_conversions or 0) + (r.rushing_2pt_conversions or 0) + (r.receiving_2pt_conversions or 0)}
            act[r.player_id] = D.points({k: (0 if v != v else v) for k, v in line.items()}, "dk")
        g = [r for r in rows if r["pid"] in act]
        if len(g) >= 10:
            y = np.array([act[r["pid"]] for r in g]); a = np.array([r["app"] for r in g]); b = np.array([r["props"] for r in g]); m = (a + b) / 2
            out["graded"] = {"players": len(g), "typical_miss": {"app": round(float(np.abs(y - a).mean()), 2), "props": round(float(np.abs(y - b).mean()), 2), "blend": round(float(np.abs(y - m).mean()), 2)},
                             "rmse": {"app": round(float(np.sqrt(((y - a) ** 2).mean())), 2), "props": round(float(np.sqrt(((y - b) ** 2).mean())), 2), "blend": round(float(np.sqrt(((y - m) ** 2).mean())), 2)},
                             "correlation": {"app": round(float(np.corrcoef(y, a)[0, 1]), 3), "props": round(float(np.corrcoef(y, b)[0, 1]), 3), "blend": round(float(np.corrcoef(y, m)[0, 1]), 3)}}
            print("   GRADED against results:", json.dumps(out["graded"]))
        else:
            print(f"   results posted for only {len(g)} of these players so far: not graded")
    Path(__file__).with_name("props_to_proj_results.json").write_text(json.dumps(out, indent=1))
    return out


if __name__ == "__main__":
    main(*sys.argv[1:5])
