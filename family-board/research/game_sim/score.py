"""Score the backtest rows: log loss of each combo method, gain of the simulation over plain multiplying (and over the
app's same-team trim), 90% intervals from resampling whole games, and calibration (average chance vs how often it hit).
Run: python3 score.py rows.jsonl results.json [first week] [last week]
"""
import json, sys
import numpy as np, pandas as pd

rows = pd.read_json(sys.argv[1], lines=True)
lo = int(sys.argv[3]) if len(sys.argv) > 3 else 1; hi = int(sys.argv[4]) if len(sys.argv) > 4 else 99
rows = rows[(rows.week >= lo) & (rows.week <= hi)]
def ll(p, y): p = np.clip(p.astype(float), 1e-6, 1 - 1e-6); return -(y * np.log(p) + (1 - y) * np.log(1 - p))
def boot(df, gain, n=2000, seed=7):
    per = pd.Series(gain, index=df.index).groupby(df.game_id).sum(); cnt = df.groupby("game_id").size().reindex(per.index)
    rng = np.random.default_rng(seed); ids = np.arange(len(per)); bs = []
    pv, cv = per.to_numpy(), cnt.to_numpy()
    for _ in range(n):
        s = rng.integers(0, len(ids), len(ids)); bs.append(pv[s].sum() / cv[s].sum())
    return [round(float(np.percentile(bs, 5)) * 1000, 2), round(float(np.percentile(bs, 95)) * 1000, 2)]

def summary(df):
    y = df.y.to_numpy(float)
    L = {m: ll(df[m].to_numpy(), y) for m in ("indep", "sim")}
    r = {"combos": int(len(df)), "games": int(df.game_id.nunique()), "hit_rate": round(float(y.mean()), 4),
         "avg_chance": {"indep": round(float(df.indep.mean()), 4), "sim": round(float(df.sim.mean()), 4), "sim_raw": round(float(df.sim_raw.mean()), 4)},
         "avg_ratio": round(float(df.ratio.mean()), 3),
         "log_loss": {m: round(float(L[m].mean()), 5) for m in L},
         "sim_vs_indep_x1000": round(float((L["indep"] - L["sim"]).mean()) * 1000, 2), "ci90": boot(df, L["indep"] - L["sim"])}
    if "trim" in df and df.trim.notna().all():
        Lt = ll(df.trim.to_numpy(), y); r["avg_chance"]["trim"] = round(float(df.trim.mean()), 4); r["log_loss"]["trim"] = round(float(Lt.mean()), 5)
        r["sim_vs_trim_x1000"] = round(float((Lt - L["sim"]).mean()) * 1000, 2); r["ci90_vs_trim"] = boot(df, Lt - L["sim"])
    # passes: the 90% interval of the gain over multiplying sits above zero
    r["passes"] = r["ci90"][0] > 0
    return r

res = {"weeks": [int(rows.week.min()), int(rows.week.max())], "by_cat": {}, "by_kind": {}}
for cat, df in rows.groupby("cat"): res["by_cat"][cat] = summary(df)
same = rows[rows.cat == "td_pair_same"]
for k, df in same.groupby("kind"): res["by_kind"][k] = summary(df)
# calibration of the simulation's ratio itself: does a stronger simulated link mean a stronger real one?
cal = {}
for cat in ("td_pair_same", "td_over", "td_under", "td_own_win", "td_own_loss"):
    df = rows[rows.cat == cat].copy()
    if len(df) < 200: continue
    df["band"] = pd.qcut(df.ratio, 4, duplicates="drop")
    cal[cat] = [{"ratio_band": str(b), "n": int(len(g)), "observed_over_indep": round(float(g.y.sum() / g.indep.sum()), 3),
                 "sim_ratio": round(float(g.ratio.mean()), 3)} for b, g in df.groupby("band", observed=True)]
res["ratio_calibration"] = cal
json.dump(res, open(sys.argv[2], "w"), indent=1)
for cat, r in res["by_cat"].items():
    print(f"{cat:16s} n={r['combos']:6d} hit={r['hit_rate']:.4f} indep={r['avg_chance']['indep']:.4f} sim={r['avg_chance']['sim']:.4f} gain={r['sim_vs_indep_x1000']:+.2f} ci={r['ci90']} {'PASS' if r['passes'] else ''}"
          + (f" vsTrim={r['sim_vs_trim_x1000']:+.2f} {r['ci90_vs_trim']}" if 'sim_vs_trim_x1000' in r else ""))
for k, r in res["by_kind"].items(): print("  same", k, r["combos"], r["hit_rate"], r["avg_chance"], r["sim_vs_indep_x1000"], r["ci90"])
for c, v in cal.items(): print(c, v)
