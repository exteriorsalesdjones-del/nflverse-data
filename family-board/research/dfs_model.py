"""Fit and test the DFS projection model (refresh/dfs.py), and write refresh/dfs_model.json.

Walk-forward: each test season is projected by models fitted on earlier seasons only (2020 is history, fitting starts
2021). 2023-2025 are development seasons, 2026 to date is the holdout. Measured: how close the projected DraftKings /
FanDuel points are to what happened, against a player's own 10-game average; whether the floor (15th percentile) and
ceiling (85th) contain what they should; and how players in one game move together.
This tests the PROJECTION only. No salary, ownership or contest result is involved: nothing here says a lineup wins.

  PROP_CACHE=<dir from research/prop_factors_fetch.py> python3 research/dfs_model.py
"""
from __future__ import annotations

import json
import math
import os
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "refresh"))
import dfs as D  # noqa: E402

CACHE = Path(os.environ.get("PROP_CACHE", ROOT / ".data" / "prop_cache"))
FIT0, DEV, HOLD = 2021, [2023, 2024, 2025], 2026
LAMS = [3.0, 30.0, 100.0, 300.0, 1000.0]
rng = np.random.default_rng(7)


def ridge(X, y, lam, mu, sd):
    Z = (np.where(np.isnan(X), mu, X) - mu) / sd
    return float(y.mean()), np.linalg.solve(Z.T @ Z + lam * np.eye(Z.shape[1]), Z.T @ (y - y.mean()))


def fit(df: pd.DataFrame, feats: list[str], targets: list[str]) -> dict:
    X = df[feats].to_numpy(float); mu = np.nanmean(X, axis=0); mu = np.where(np.isnan(mu), 0, mu); sd = np.nanstd(X, axis=0); sd = np.where((sd == 0) | np.isnan(sd), 1, sd)
    fold = pd.factorize(df.game_id)[0] % 5; out = {}
    for t in targets:
        y = df[t].to_numpy(float); best, bl = LAMS[0], np.inf
        for lam in LAMS:
            tot = 0.0
            for k in range(5):
                tr, te = fold != k, fold == k; b0, b = ridge(X[tr], y[tr], lam, mu, sd)
                tot += (((np.where(np.isnan(X[te]), mu, X[te]) - mu) / sd @ b + b0 - y[te]) ** 2).sum()
            if tot < bl:
                best, bl = lam, tot
        b0, b = ridge(X, y, best, mu, sd); out[t] = {"b0": round(b0, 5), "b": [round(float(v), 5) for v in b], "lam": best}
    return {"features": feats, "mu": [round(float(v), 5) for v in mu], "sd": [round(float(v), 5) for v in sd], "targets": out}


def p_over(mean, th, cv):
    """Chance a yardage total reaches a bonus threshold: gamma with the given spread (Wilson-Hilferty)."""
    mean = np.maximum(np.asarray(mean, float), 0.1); k = 1 / cv ** 2
    z = ((th / mean) ** (1 / 3) - (1 - 1 / (9 * k))) / math.sqrt(1 / (9 * k))
    return 0.5 * (1 - np.vectorize(math.erf)(z / math.sqrt(2)))


def site_points(pr: pd.DataFrame, site: str, cv: dict) -> np.ndarray:
    s = D.SCORING[site]; p = sum(s[k] * pr[k] for k in D.COMPONENTS if k in pr.columns)
    return p + sum(b * p_over(pr[k], th, cv[k]) for k, (th, b) in s["bonus"].items() if k in pr.columns)


PROBS = [0.01, 0.05, 0.10, 0.15, 0.25, 0.35, 0.50, 0.65, 0.75, 0.85, 0.90, 0.95, 0.99]


def curve(tab: dict, mu: float) -> np.ndarray:
    """Outcome at each of PROBS for a player projected at mu: the measured outcomes of past players projected in the
    same range, interpolated between ranges (scaled beyond the ends). Same rule as artifact/dfs.js outcomeCurve()."""
    m = tab["m"]; q = np.array(tab["q"], float)
    if mu <= m[0]:
        return q[0] * (mu / m[0] if tab.get("scale", True) and m[0] > 0 else 1) + (0 if tab.get("scale", True) else mu - m[0])
    if mu >= m[-1]:
        return q[-1] * (mu / m[-1]) if tab.get("scale", True) else q[-1] + (mu - m[-1])
    i = int(np.searchsorted(m, mu)) - 1; w = (mu - m[i]) / (m[i + 1] - m[i])
    return q[i] * (1 - w) + q[i + 1] * w


def pit(tab: dict, mu: float, y: float) -> float:
    """Where an actual result sits on that curve (0-1)."""
    c = curve(tab, mu)
    return float(np.interp(y, c, PROBS, left=0.005, right=0.995))


def main():
    games = pd.read_csv(CACHE / "games.csv"); games = games[games.season.between(2020, HOLD) & games.result.notna()]
    weekly = D.read_weekly(CACHE, range(2020, HOLD + 1)); players = pd.read_parquet(CACHE / "players.parquet")
    snaps = D.read_snaps(CACHE, range(2021, HOLD + 1), players)
    st, d, k = D.build(weekly, games, snaps)
    st = st[st.season >= FIT0]; d = d[(d.season >= FIT0) & d.dst.notna() & d.d_dst.notna()]; k = k[(k.season >= FIT0) & k.k_ew.notna()]
    through = int(st[st.season == HOLD].week.max())
    frames = {"QB": st[D.eligible(st, "QB")], "RB": st[D.eligible(st, "RB")], "WRTE": st[D.eligible(st, "WRTE")], "DST": d, "K": k}
    # spread of each yardage stat around its projection (for the bonus chance), from the development seasons
    oos = {g: [] for g in frames}
    for Y in DEV + [HOLD]:
        for g, df in frames.items():
            tr, te = df[df.season < Y], df[df.season == Y]
            if not len(te) or not len(tr):
                continue
            m = fit(tr, D.FEATS[g], D.TARGETS[g]); pr = D.apply({"models": {g: m}}, g, te); pr["season"] = Y
            oos[g].append(pd.concat([te.reset_index(drop=True), pr.add_prefix("P_").reset_index(drop=True)], axis=1))
    oos = {g: pd.concat(v, ignore_index=True) for g, v in oos.items()}
    sk = pd.concat([oos["QB"], oos["RB"], oos["WRTE"]], ignore_index=True)
    dev = sk[sk.season.isin(DEV)]; cv = {}
    for stat in ("pass_yds", "rush_yds", "rec_yds"):
        x = dev[dev[f"P_{stat}"].fillna(0) > (150 if stat == "pass_yds" else 25)]
        cv[stat] = round(float((x[stat] - x[f"P_{stat}"]).std() / x[f"P_{stat}"].mean()), 3)
    for site in D.SCORING:
        sk[f"P_{site}"] = site_points(sk[[c for c in sk.columns if c.startswith("P_")]].rename(columns=lambda c: c[2:]).fillna(0), site, cv)
    oos["DST"]["P_dk"] = oos["DST"].P_dst; oos["DST"]["dk"] = oos["DST"].dst; oos["DST"]["pos"] = "DST"
    oos["K"]["P_dk"] = oos["K"].P_kpts; oos["K"]["dk"] = oos["K"].kpts; oos["K"]["pos"] = "K"
    for g in ("DST", "K"):
        oos[g]["P_fd"] = oos[g].P_dk; oos[g]["fd"] = oos[g].dk
    allp = pd.concat([sk, oos["DST"], oos["K"]], ignore_index=True)
    # outcome curves: what players projected in each range actually scored (development seasons only)
    dist = {}
    dv = allp[allp.season.isin(DEV)]
    for site in D.SCORING:
        dist[site] = {}
        for pos, g in dv.groupby("pos"):
            g = g[g[f"P_{site}"].notna()]; q = pd.qcut(g[f"P_{site}"], 4 if pos in ("QB", "K", "DST") else 7, duplicates="drop")
            ms, qs = [], []
            for _, x in g.groupby(q, observed=True):
                ms.append(round(float(x[f"P_{site}"].mean()), 3)); qs.append([round(float(v), 2) for v in np.quantile(x[site], PROBS)])
            dist[site][pos] = {"m": ms, "q": qs, "scale": pos != "DST"}
    # ---- test results
    test = {}
    for label, seas in (("development 2023-2025", DEV), ("holdout 2026", [HOLD])):
        t = allp[allp.season.isin(seas)]; res = {}
        for pos in ["QB", "RB", "WR", "TE", "DST", "K", "all"]:
            x = t if pos == "all" else t[t.pos == pos]
            x = x[x.P_dk.notna()]
            if len(x) < 30:
                continue
            e = x.dk - x.P_dk; r = {"player_games": int(len(x)), "avg_points": round(float(x.dk.mean()), 2), "typical_miss": round(float(e.abs().mean()), 2),
                                    "rmse": round(float(np.sqrt((e ** 2).mean())), 2), "correlation": round(float(np.corrcoef(x.dk, x.P_dk)[0, 1]), 3), "bias": round(float(e.mean()), 2)}
            if pos in D.SKILL or pos == "all":
                n = x[x.ew10_dk.notna()] if "ew10_dk" in x else x.iloc[:0]
                if len(n) > 30:
                    r["error_removed_vs_own_10_game_average_pct"] = round(float(1 - ((n.dk - n.P_dk) ** 2).sum() / ((n.dk - n.ew10_dk) ** 2).sum()) * 100, 1)
                    r["correlation_own_average"] = round(float(np.corrcoef(n.dk, n.ew10_dk)[0, 1]), 3)
            for site in D.SCORING:      # do the floor (15th percentile) and ceiling (85th) hold what they should?
                cv_ = [curve(dist[site][p_], m_) for p_, m_ in zip(x.pos, x[f"P_{site}"].values)]
                lo = np.array([c[PROBS.index(0.15)] for c in cv_]); hi = np.array([c[PROBS.index(0.85)] for c in cv_])
                r[f"{site}_below_floor_pct"] = round(float((x[site].values < lo).mean()) * 100, 1); r[f"{site}_above_ceiling_pct"] = round(float((x[site].values > hi).mean()) * 100, 1)
            res[pos] = r
        test[label] = res
    # ---- how players in one game move together (standardised misses, all test seasons)
    from statistics import NormalDist
    z = allp[allp.P_dk.notna()].copy(); inv = NormalDist().inv_cdf
    z["z"] = [inv(pit(dist["dk"][p_], m_, y_)) for p_, m_, y_ in zip(z.pos, z.P_dk.values, z.dk.values)]
    z["role"] = z.pos
    wr = z[z.pos == "WR"]; z.loc[wr.index, "role"] = np.where(wr.groupby(["game_id", "team"]).P_dk.rank(ascending=False, method="first") == 1, "WR1", "WR")
    z = z[["game_id", "team", "opp", "role", "z", "pid" if "pid" in z else "team"]]
    corr = {"same": {}, "opp": {}}
    for kind, on in (("same", ["game_id", "team"]), ("opp", None)):
        a = z.rename(columns={"role": "ra", "z": "za"}); b = z.rename(columns={"role": "rb", "z": "zb"})
        m = a.merge(b, on=on) if on else a.merge(b, left_on=["game_id", "team"], right_on=["game_id", "opp"])
        if kind == "same":
            m = m[m.index.values != -1]; m = m[(m.za != m.zb) | (m.ra != m.rb)]
        for (ra, rb), g in m.groupby(["ra", "rb"]):
            if len(g) >= 150 and (ra <= rb or kind == "opp"):
                corr[kind][f"{ra}|{rb}"] = round(float(np.corrcoef(g.za, g.zb)[0, 1]), 3)
    # ---- the model the app uses: fitted on everything played so far
    models = {g: fit(df, D.FEATS[g], D.TARGETS[g]) for g, df in frames.items()}
    doc = {"name": "dfs-usage-v2", "consts": st.attrs.get("consts") or {}, "trained_through": f"{HOLD} Week {through}", "fitted_on": f"{FIT0}-{HOLD} regular seasons ({sum(len(v) for v in frames.values())} rows)",
           "models": models, "yard_cv": cv, "dist": {**dist, "yard_cv": cv, "probs": PROBS}, "corr": corr, "test": test,
           "notes": ["Projection tested walk-forward on past seasons; not tested against DFS contests, salaries or ownership.",
                     "Floor / ceiling = 15th / 85th percentile of what past players projected in the same range actually scored (2023-2025), checked on 2026.",
                     "Defense points use the opponent's final score as points allowed (the sites exclude points scored against the offense)."]}
    (ROOT / "refresh" / "dfs_model.json").write_text(json.dumps(doc, separators=(",", ":")))
    Path(__file__).with_name("dfs_model_results.json").write_text(json.dumps({"yard_cv": cv, "dist": dist, "corr": corr, "test": test}, indent=1))
    for lab, res in test.items():
        print("\n==", lab)
        for pos, r in res.items():
            print(f"  {pos:4s}", json.dumps(r))
    print("\nyard spread", cv, "\ncorr same", json.dumps(corr["same"]), "\ncorr opp", json.dumps(corr["opp"])[:400])


if __name__ == "__main__":
    main()
