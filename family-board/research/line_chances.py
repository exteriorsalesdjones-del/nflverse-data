"""Game-line chances: do the books' no-margin chances beat simple baselines?  (Dec 1 2026)

Data: nflverse schedules (games.csv): closing moneylines, spread and total with both prices, 2015-2026 regular season.
For each market the no-margin chance divides each side's implied chance by their sum (the "multiplicative" method).
Baselines, each fitted on earlier seasons only:
  moneyline  - home team's win rate; and the closing spread turned into a win chance with a normal curve
  spread     - 50% for each side (a push is left out)
  total      - 50% (pushes left out); and the earlier seasons' over rate
Scored by log loss (lower is better) on 2023-2025 (development) and 2026 through the latest final week (held out).
Uncertainty: 90% interval from resampling games.

  python3 research/line_chances.py <games.csv>      -> research/line_chances_results.json
"""
import json, math, sys
from pathlib import Path
import numpy as np
import pandas as pd

rng = np.random.default_rng(20261201)
OUT = Path(__file__).with_name("line_chances_results.json")


def imp(a):
    return 100 / (a + 100) if a > 0 else -a / (-a + 100)


def nv(a, b):
    x, y = imp(a), imp(b)
    return x / (x + y)


def ll(y, p):
    p = np.clip(np.asarray(p, float), 1e-6, 1 - 1e-6); y = np.asarray(y, float)
    return -(y * np.log(p) + (1 - y) * np.log(1 - p))


def ncdf(z):
    return 0.5 * (1 + np.vectorize(math.erf)(z / math.sqrt(2)))


def boot(diff, B=4000):
    d = np.asarray(diff); idx = rng.integers(0, len(d), (B, len(d)))
    m = d[idx].mean(1)
    return [round(float(np.quantile(m, .05)) * 1000, 2), round(float(np.quantile(m, .95)) * 1000, 2)]


def score(name, y, pmain, bases):
    out = {"n": int(len(y)), "log_loss": round(float(ll(y, pmain).mean()), 4), "baselines": {}}
    for bn, pb in bases.items():
        d = ll(y, pb) - ll(y, pmain)       # positive = market chance better
        out["baselines"][bn] = {"log_loss": round(float(ll(y, pb).mean()), 4), "gain_x1000": round(float(d.mean()) * 1000, 2), "ci90_x1000": boot(d)}
    # calibration in 5 bands
    q = pd.qcut(pd.Series(pmain), 5, duplicates="drop")
    out["calibration"] = [{"band": f"{iv.left:.2f}-{iv.right:.2f}", "n": int(m.sum()), "pred": round(float(np.mean(np.asarray(pmain)[m])), 3),
                           "actual": round(float(np.mean(np.asarray(y)[m])), 3)} for iv in q.cat.categories for m in [(q == iv).values] if m.sum()]
    return out


def run(g, test_seasons, label):
    res = {}
    tr = g[g.season < min(test_seasons)]; te = g[g.season.isin(test_seasons)]
    # moneyline
    m = te.dropna(subset=["away_moneyline", "home_moneyline", "result"]); m = m[m.result != 0]
    y = (m.result > 0).astype(int).values
    p = np.array([nv(h, a) for h, a in zip(m.home_moneyline, m.away_moneyline)])
    t2 = tr.dropna(subset=["result", "spread_line"]); t2 = t2[t2.result != 0]
    home_rate = float((t2.result > 0).mean()); sd = float(np.std(t2.result - t2.spread_line))
    res["moneyline"] = score("ml", y, p, {"home team win rate": np.full(len(y), home_rate), "spread turned into a win chance": ncdf(m.spread_line.values / sd)})
    res["moneyline"].update({"home_rate": round(home_rate, 3), "spread_sd": round(sd, 2)})
    # spread (home covers)
    s = te.dropna(subset=["home_spread_odds", "away_spread_odds", "result", "spread_line"]); s = s[(s.result - s.spread_line) != 0]
    y = ((s.result - s.spread_line) > 0).astype(int).values
    p = np.array([nv(h, a) for h, a in zip(s.home_spread_odds, s.away_spread_odds)])
    res["spread"] = score("spread", y, p, {"50% each side": np.full(len(y), .5)})
    # total (over)
    t = te.dropna(subset=["over_odds", "under_odds", "total", "total_line"]); t = t[(t.total - t.total_line) != 0]
    y = ((t.total - t.total_line) > 0).astype(int).values
    p = np.array([nv(o, u) for o, u in zip(t.over_odds, t.under_odds)])
    tt = tr.dropna(subset=["total", "total_line"]); tt = tt[(tt.total - tt.total_line) != 0]
    res["total"] = score("total", y, p, {"50% each side": np.full(len(y), .5), "earlier seasons' over rate": np.full(len(y), float(((tt.total - tt.total_line) > 0).mean()))})
    # how far the no-margin chance ever moves from 50% on spreads and totals
    res["spread"]["no_margin_range"] = [round(float(np.min(p)), 3), round(float(np.max(p)), 3)]
    return res


def main(path):
    g = pd.read_csv(path, low_memory=False)
    g = g[(g.game_type == "REG") & (g.season >= 2015) & g.result.notna()]
    out = {"note": "Closing prices from nflverse schedules. Gain = baseline log loss minus no-margin chance log loss, per game x1000 (positive = the books' chance is better).",
           "development_2023_2025": run(g, [2023, 2024, 2025], "dev"),
           "holdout_2026": run(g, [2026], "2026"),
           "holdout_2026_weeks": sorted(int(w) for w in g[g.season == 2026].week.unique())}
    OUT.write_text(json.dumps(out, indent=1))
    print(json.dumps(out, indent=1))


if __name__ == "__main__":
    main(sys.argv[1])
