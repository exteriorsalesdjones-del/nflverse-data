"""Player props: the app's stat projections and the books' no-margin chance, graded on finished games.  (Dec 1 2026)

THIN TEST. Prop lines are archived only since the Week 12 feed pulls (5 games). Read the result as a first look.
Rows: odds_feed_history.json "props" (main line, both prices, book's no-margin chance f, sharp book's chance rf at its own line).
Outcome: nflverse weekly player stats for that game. Pushes (stat exactly on the line) are left out.
Chances compared, all for the Over:
  sharp   - the sharp book's no-margin chance when it quotes the same line, else the book's own no-margin chance (f)
  model   - the app's DFS projection (dfs.json, built from earlier weeks) turned into a chance of clearing the line:
            yards and attempts as a gamma curve with the spread measured in research/dfs_model.py, counts as Poisson
  coin    - 50%
Note: dfs.json's projection model was refitted after Week 12 (trained_through Week 12), so the model row is slightly
optimistic for this week. Scored by log loss (lower is better), 90% interval from resampling games.

  python3 research/props_check.py <odds_feed_history.json> <dfs.json> <stats_player_week_2026.csv>
"""
import json, math, sys
from pathlib import Path
import numpy as np
import pandas as pd

OUT = Path(__file__).with_name("props_check_results.json")
rng = np.random.default_rng(1201)
CV = {"rec_yds": 0.714, "rush_yds": 0.645, "pass_yds": 0.305, "rush_att": 0.32, "pass_att": 0.2, "pass_cmp": 0.22}
STAT = {"rec": "receptions", "rec_yds": "receiving_yards", "rush_yds": "rushing_yards", "rush_att": "carries",
        "pass_yds": "passing_yards", "pass_att": "attempts", "pass_cmp": "completions", "pass_td": "passing_tds"}


def gamma_sf(x, mean, cv):
    """P(X > x) for a gamma with this mean and coefficient of variation (regularized upper incomplete gamma)."""
    if mean <= 0: return 0.0
    k = 1 / cv ** 2; th = mean / k; z = x / th
    # series for the lower incomplete gamma
    s, term, n = 0.0, 1.0 / k, 0
    while n < 500:
        s += term; n += 1; term *= z / (k + n)
        if term < 1e-12 * s: break
    lower = math.exp(-z + k * math.log(z) - math.lgamma(k)) * s if z > 0 else 0.0
    return max(0.0, min(1.0, 1 - lower))


def pois_sf(x, lam):
    """P(X > x) for x a half-point line."""
    k = math.floor(x); return 1 - sum(math.exp(-lam) * lam ** i / math.factorial(i) for i in range(k + 1))


def model_mean(pl, stat):
    c, o = pl.get("c", {}), pl.get("opp") or {}
    if stat in ("rec", "rec_yds", "rush_yds", "pass_yds", "pass_td"): return c.get(stat)
    if stat == "rush_att": return o.get("car")
    if stat == "pass_att": return o.get("att")
    if stat == "pass_cmp":
        a = o.get("att"); return a * 0.64 if a else None
    return None


def model_chance(mean, stat, line):
    if mean is None: return None
    if stat in ("rec", "pass_td"): return pois_sf(line, mean)
    return gamma_sf(line, mean, CV[stat])


def ll(y, p):
    p = np.clip(np.asarray(p, float), 1e-4, 1 - 1e-4); return -(y * np.log(p) + (1 - y) * np.log(1 - p))


def boot(d, g, B=4000):
    games = np.unique(g); idx = {k: np.where(g == k)[0] for k in games}; out = []
    for _ in range(B):
        pick = rng.choice(games, len(games)); rows = np.concatenate([idx[k] for k in pick]); out.append(d[rows].mean())
    return [round(float(np.quantile(out, .05)) * 1000, 1), round(float(np.quantile(out, .95)) * 1000, 1)]


def main(hist, dfs, stats):
    props = json.load(open(hist))["props"]; pl = json.load(open(dfs))["players"]
    st = pd.read_csv(stats, low_memory=False); st = st[st.season_type == "REG"].set_index(["game_id", "player_id"])
    rows = []
    for r in props:
        if not r.get("id") or (r["g"], r["id"]) not in st.index: continue
        actual = float(st.loc[(r["g"], r["id"]), STAT[r["s"]]] or 0)
        if actual == r["l"]: continue
        sharp = r["rf"] if r.get("rf") is not None and r.get("rl") == r["l"] else r.get("f")
        mp = model_chance(model_mean(pl.get(r["id"], {}), r["s"]), r["s"], r["l"]) if r["id"] in pl and pl[r["id"]].get("g") == r["g"] else None
        rows.append({"g": r["g"], "s": r["s"], "y": int(actual > r["l"]), "sharp": sharp, "model": mp, "book": r["b"], "o": r["o"], "u": r["u"]})
    df = pd.DataFrame(rows)
    df = df.dropna(subset=["sharp", "model"])
    # one row per player-stat (the two books usually share the line): keep the first
    y, g = df.y.values, df.g.values
    res = {"n": int(len(df)), "games": int(df.g.nunique()), "over_rate": round(float(y.mean()), 3), "by_stat": df.s.value_counts().to_dict(),
           "log_loss": {k: round(float(ll(y, df[k] if k != "coin" else np.full(len(y), .5)).mean()), 4) for k in ["sharp", "model", "coin"]}}
    for a, b in [("sharp", "coin"), ("model", "coin"), ("model", "sharp")]:
        pa = df[a].values; pb = df[b].values if b != "coin" else np.full(len(y), .5)
        d = ll(y, pb) - ll(y, pa)
        res[f"{a}_vs_{b}"] = {"gain_x1000": round(float(d.mean()) * 1000, 1), "ci90_x1000": boot(d, g)}
    # flat one-unit bets where the model's chance beats the price's implied chance by 5+ points
    def imp(a): return 100 / (a + 100) if a > 0 else -a / (-a + 100)
    def payout(a): return a / 100 if a > 0 else 100 / -a
    bets = []
    for _, r in df.iterrows():
        for side, pr, pm in (("over", r.o, r.model), ("under", r.u, 1 - r.model)):
            if pr is None or pd.isna(pr): continue
            if pm - imp(pr) >= 0.05: bets.append(payout(pr) if (r.y == 1) == (side == "over") else -1.0)
    res["model_edge_5pts_flat_bets"] = {"n": len(bets), "units": round(sum(bets), 2), "roi": round(sum(bets) / len(bets), 3) if bets else None}
    res["note"] = "gain = log loss of the second minus the first, x1000 (positive = first is better). Thin: one week, a handful of games."
    OUT.write_text(json.dumps(res, indent=1)); print(json.dumps(res, indent=1))


if __name__ == "__main__":
    main(*sys.argv[1:4])
