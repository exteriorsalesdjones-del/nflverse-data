"""Stacks on real past weeks (research log run 11; agenda items 6 and 15). No salaries are involved.

Each season 2021-2026 is projected by a model fitted on the other five seasons, and its outcome curves and
co-movement numbers also come from the other five, so every result below is on games the numbers were not fitted on.
The simulation is the app's own method (artifact/dfs.js simulate): each player's score is drawn from his outcome
curve, and players in one game are tied together by one number per pair of roles.

 1. Pairs: do a quarterback and his receivers have big games together as often as that method says?
 2. Stack ceilings: is the simulated floor / ceiling right for the combined score of a stack?
 3. Lineups: the same lineup with and without the stack (each stacked player swapped for a player of the same
    position and projection from another game). How much more often does the stacked one reach the top 1% of a real
    week, and how many points of score is that worth? The same question is then put to the simulation.
 4. Top players: is the outcome curve as wide as real results for the highest projections, where the curve table
    ends and the curve is stretched?

Two candidate corrections are tested alongside today's method: a finer table of ties (second wide receiver and first
tight end get their own numbers) and a curve rule for projections beyond the table's last range (ten ranges instead
of seven, and the upper half of the curve widening with the square root of the projection instead of in proportion).

  GAMES_CSV=<fresh games.csv> PROP_CACHE=<dir from research/prop_factors_fetch.py> python3 research/stacks_real.py
  (STACK_CACHE=<dir> keeps the projected table between runs)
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
sys.path.insert(0, str(ROOT / "refresh")); sys.path.insert(0, str(Path(__file__).resolve().parent))
import dfs as D  # noqa: E402
import dfs_model as M  # noqa: E402

CACHE = Path(os.environ.get("PROP_CACHE", ROOT / ".data" / "prop_cache"))
SEASONS = [2021, 2022, 2023, 2024, 2025, 2026]
PROBS = np.array(M.PROBS)
Z85 = 1.0364334
rng = np.random.default_rng(11)


def ncdf(x):
    """Normal distribution function (Abramowitz and Stegun 7.1.26, error under 1e-7), vectorised."""
    x = np.asarray(x, float); t = 1 / (1 + 0.3275911 * np.abs(x) / math.sqrt(2))
    e = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * np.exp(-x * x / 2)
    return 0.5 * (1 + np.sign(x) * e)


def at_prob(curves, u):
    """Score at probability u on each player's curve (same rule as artifact/dfs.js atProb). curves: players x 13,
    u: players x draws."""
    n = len(PROBS); out = np.empty_like(u)
    for i in range(curves.shape[0]):
        c = curves[i]; v = np.interp(u[i], PROBS, c)
        hi = u[i] >= PROBS[-1]
        if hi.any():
            v = np.where(hi, c[-1] + (u[i] - PROBS[-1]) / (1 - PROBS[-1]) * (c[-1] - c[-2]), v)
        out[i] = v
    return out


def both_high(rho, a=Z85):
    """Chance two standard normal scores tied by rho are both above a."""
    if abs(rho) < 1e-9:
        return float((1 - ncdf(a)) ** 2)
    x = np.linspace(a, 8, 4001); f = np.exp(-x * x / 2) / math.sqrt(2 * math.pi) * (1 - ncdf((a - rho * x) / math.sqrt(1 - rho * rho)))
    return float(((f[1:] + f[:-1]) / 2 * np.diff(x)).sum())


# ------------------------------------------------------------------------------------------------ projected table
def table():
    keep = os.environ.get("STACK_CACHE")
    if keep and (Path(keep) / "allp.parquet").exists():
        return pd.read_parquet(Path(keep) / "allp.parquet"), json.loads((Path(keep) / "fits.json").read_text())
    games = pd.read_csv(os.environ.get("GAMES_CSV", CACHE / "games.csv")); games = games[games.season.between(2020, SEASONS[-1]) & games.result.notna()]
    weekly = D.read_weekly(CACHE, range(2020, SEASONS[-1] + 1)); players = pd.read_parquet(CACHE / "players.parquet")
    snaps = D.read_snaps(CACHE, range(2021, SEASONS[-1] + 1), players)
    st, d, _ = D.build(weekly, games, snaps)
    st = st[st.season >= SEASONS[0]]; d = d[(d.season >= SEASONS[0]) & d.dst.notna() & d.d_dst.notna()]
    frames = {"QB": st[D.eligible(st, "QB")], "RB": st[D.eligible(st, "RB")], "WRTE": st[D.eligible(st, "WRTE")], "DST": d}
    oos = {g: [] for g in frames}
    for Y in SEASONS:                     # each season projected by a model fitted on the other five
        for g, df in frames.items():
            tr, te = df[df.season != Y], df[df.season == Y]
            m = M.fit(tr, D.FEATS[g], D.TARGETS[g]); pr = D.apply({"models": {g: m}}, g, te)
            oos[g].append(pd.concat([te.reset_index(drop=True), pr.add_prefix("P_").reset_index(drop=True)], axis=1))
        print("  projected", Y, flush=True)
    oos = {g: pd.concat(v, ignore_index=True) for g, v in oos.items()}
    sk = pd.concat([oos["QB"], oos["RB"], oos["WRTE"]], ignore_index=True); sk["P_dk"] = np.nan
    pc = [c for c in sk.columns if c.startswith("P_") and c != "P_dk"]
    for Y in SEASONS:                     # spread of yardage around its projection (bonus chance), from the other seasons
        o = sk[sk.season != Y]; cv = {}
        for stat in ("pass_yds", "rush_yds", "rec_yds"):
            x = o[o[f"P_{stat}"].fillna(0) > (150 if stat == "pass_yds" else 25)]
            cv[stat] = float((x[stat] - x[f"P_{stat}"]).std() / x[f"P_{stat}"].mean())
        r = sk.season == Y; sk.loc[r, "P_dk"] = M.site_points(sk.loc[r, pc].rename(columns=lambda c: c[2:]).fillna(0), "dk", cv)
    ds = oos["DST"].copy(); ds["P_dk"] = ds.P_dst; ds["dk"] = ds.dst; ds["pos"] = "DST"; ds["pid"] = "DST-" + ds.team; ds["name"] = ds.team + " defense"
    cols = ["season", "week", "game_id", "team", "opp", "pos", "pid", "name", "P_dk", "dk"]
    allp = pd.concat([sk[[c for c in cols if c in sk.columns]], ds[cols]], ignore_index=True); allp = allp[allp.P_dk.notna() & allp.dk.notna()].reset_index(drop=True)
    fits = {}
    from statistics import NormalDist
    inv = NormalDist().inv_cdf; allp["z"] = np.nan; allp["role"] = allp.pos
    wr = allp[allp.pos == "WR"]; rk = wr.groupby(["game_id", "team"]).P_dk.rank(ascending=False, method="first")
    allp.loc[wr.index, "role"] = np.where(rk == 1, "WR1", "WR")
    # a finer split, by rank on the team that game: second wide receiver and first tight end get their own numbers
    allp["role2"] = allp.role; allp.loc[wr.index, "role2"] = np.where(rk == 1, "WR1", np.where(rk == 2, "WR2", "WR"))
    te = allp[allp.pos == "TE"]; allp.loc[te.index, "role2"] = np.where(te.groupby(["game_id", "team"]).P_dk.rank(ascending=False, method="first") == 1, "TE1", "TE")
    for Y in SEASONS:                     # outcome curves for season Y from what the other seasons' players scored
        o = allp[allp.season != Y]; dist = {}
        for pos, g in o.groupby("pos"):
            q = pd.qcut(g.P_dk, 4 if pos in ("QB", "DST") else 7, duplicates="drop"); ms, qs = [], []
            for _, x in g.groupby(q, observed=True):
                ms.append(float(x.P_dk.mean())); qs.append([float(v) for v in np.quantile(x.dk, PROBS)])
            dist[pos] = {"m": ms, "q": qs, "scale": pos != "DST"}
        fits[str(Y)] = {"dist": dist}
    for Y in SEASONS:                     # where each result sat on its own season's curve, as a normal score
        r = allp.season == Y; dist = fits[str(Y)]["dist"]
        allp.loc[r, "z"] = [inv(M.pit(dist[p_], m_, y_)) for p_, m_, y_ in zip(allp.pos[r], allp.P_dk[r].values, allp.dk[r].values)]
    # where each result would sit on the curves of every other season is not needed: co-movement for season Y uses the
    # normal scores of the other seasons as computed on their own curves
    for Y in SEASONS:
        for col, key in (("role", "corr"), ("role2", "corr2")):
            z = allp[allp.season != Y][["game_id", "team", "opp", col, "z", "pid"]].rename(columns={col: "role"}); corr = {"same": {}, "opp": {}}
            for kind in ("same", "opp"):
                a = z.rename(columns={"role": "ra", "z": "za", "pid": "pa"}); b = z.rename(columns={"role": "rb", "z": "zb", "pid": "pb"})
                m = a.merge(b, on=["game_id", "team"]) if kind == "same" else a.merge(b, left_on=["game_id", "team"], right_on=["game_id", "opp"])
                if kind == "same":
                    m = m[m.pa != m.pb]
                for (ra, rb), g in m.groupby(["ra", "rb"]):
                    if len(g) >= 150 and (ra <= rb or kind == "opp"):
                        corr[kind][f"{ra}|{rb}"] = float(np.corrcoef(g.za, g.zb)[0, 1])
            fits[str(Y)][key] = corr
    if keep:
        Path(keep).mkdir(parents=True, exist_ok=True); allp.to_parquet(Path(keep) / "allp.parquet"); (Path(keep) / "fits.json").write_text(json.dumps(fits))
    return allp, fits


MED = list(M.PROBS).index(0.5)
RANGES10 = {"QB": 6, "RB": 10, "WR": 10, "TE": 10, "DST": 4}


def curve_k(tab, mu, k=1.0):
    """Outcome curve; beyond the table's last range the upper half widens with (projection ratio) ** k. k = 1 is
    today's rule (everything in proportion)."""
    m = tab["m"]
    if k == 1.0 or mu <= m[-1] or not tab.get("scale", True):
        return np.asarray(M.curve(tab, mu), float)
    q = np.array(tab["q"][-1], float); r = mu / m[-1]; c = q * r
    return np.where(np.arange(len(c)) > MED, c[MED] + (q - q[MED]) * r ** k, c)


def tables(allp, ranges):
    """Outcome-curve tables for each season from the other seasons, with the given number of ranges per position."""
    out = {}
    for Y in SEASONS:
        o = allp[allp.season != Y]; dist = {}
        for pos, g in o.groupby("pos"):
            qc = pd.qcut(g.P_dk, ranges[pos], duplicates="drop"); ms, qs = [], []
            for _, x in g.groupby(qc, observed=True):
                ms.append(float(x.P_dk.mean())); qs.append([float(v) for v in np.quantile(x.dk, PROBS)])
            dist[pos] = {"m": ms, "q": qs, "scale": pos != "DST"}
        out[str(Y)] = dist
    return out


def look(corr, ra, rb, same):
    t = corr["same" if same else "opp"]; v = t.get(f"{ra}|{rb}")
    return t.get(f"{rb}|{ra}", 0.0) if v is None else v


def boot(weeks, fn, n=1000):
    """90% range of fn(list of week keys) when whole weeks are redrawn."""
    weeks = list(weeks); out = [fn([weeks[i] for i in rng.integers(0, len(weeks), len(weeks))]) for _ in range(n)]
    return np.nanpercentile(np.array(out, float), [5, 95], axis=0)


# ------------------------------------------------------------------------------------------------------ 1. pairs
def playable(a):
    return a[((a.pos == "QB")) | ((a.pos == "RB") & (a.P_dk >= 8)) | ((a.pos == "WR") & (a.P_dk >= 8)) | ((a.pos == "TE") & (a.P_dk >= 5)) | (a.pos == "DST")]


def pairs(allp, fits):
    a = playable(allp)[["season", "week", "game_id", "team", "opp", "role", "role2", "z", "pid"]]
    out = []
    want = [("same", "QB", "WR1", "Quarterback and his top receiver"), ("same", "QB", "WR", "Quarterback and another of his wide receivers"), ("same", "QB", "TE", "Quarterback and his tight end"),
            ("same", "QB", "RB", "Quarterback and his running back"), ("same", "WR", "WR1", "Two wide receivers on one team"), ("same", "RB", "WR1", "Running back and his team's top receiver"),
            ("same", "DST", "RB", "Running back and his own defense"), ("opp", "QB", "QB", "The two quarterbacks"), ("opp", "QB", "WR1", "Quarterback and the other team's top receiver"),
            ("opp", "WR1", "WR1", "The two top receivers"), ("opp", "RB", "RB", "Running backs on opposite teams"), ("opp", "DST", "QB", "Quarterback and the defense he faces")]
    for kind, ra, rb, label in want:
        x = a[a.role == ra].rename(columns={"z": "za", "pid": "pa", "role2": "r2a"}); y = a[a.role == rb].rename(columns={"z": "zb", "pid": "pb", "role2": "r2b"})
        m = x.merge(y[["game_id", "team", "opp", "zb", "pb", "r2b"]], on=["game_id", "team"], suffixes=("", "_b")) if kind == "same" else x.merge(y[["game_id", "opp", "zb", "pb", "r2b"]], left_on=["game_id", "team"], right_on=["game_id", "opp"], suffixes=("", "_b"))
        m = m[m.pa != m.pb]
        if kind == "opp" and ra == rb:
            m = m[m.pa < m.pb]
        if len(m) < 200:
            continue
        m["wk"] = m.season * 100 + m.week; m["rho"] = [look(fits[str(s)]["corr"], ra, rb, kind == "same") for s in m.season]
        m["rho2"] = [look(fits[str(s)]["corr2"], x_, y_, kind == "same") for s, x_, y_ in zip(m.season, m.r2a, m.r2b)]
        ta, tb = np.quantile(m.za, 0.85), np.quantile(m.zb, 0.85); m["hit"] = ((m.za > ta) & (m.zb > tb)).astype(float)
        by = {w: g for w, g in m.groupby("wk")}
        def stat(ws):
            g = pd.concat([by[w] for w in ws]); return [g.hit.mean() * 100, np.corrcoef(g.za, g.zb)[0, 1]]
        lo, hi = boot(by.keys(), stat, 400)
        exp = float(np.mean([both_high(r) for r in m.rho.round(3).unique()])) * 100 if m.rho.nunique() < 50 else float("nan")
        out.append({"pair": label, "pairs": int(len(m)), "tie_assumed": round(float(m.rho.mean()), 3), "tie_finer_table": round(float(m.rho2.mean()), 3), "both_big_finer_table_pct": round(float(np.mean([both_high(r) for r in m.rho2.round(2)])) * 100, 2), "tie_real": round(float(np.corrcoef(m.za, m.zb)[0, 1]), 3), "tie_real_90": [round(float(lo[1]), 3), round(float(hi[1]), 3)],
                    "both_big_real_pct": round(float(m.hit.mean() * 100), 2), "both_big_real_90": [round(float(lo[0]), 2), round(float(hi[0]), 2)], "both_big_simulated_pct": round(exp, 2), "both_big_if_unrelated_pct": 2.25})
    return out


def by_rank(allp, fits):
    """Ties by a receiver's rank on his team, every player the model projects (no minimum projection)."""
    a = allp[["season", "week", "game_id", "team", "opp", "role", "role2", "z", "pid", "P_dk"]]; q = a[a.role2 == "QB"].rename(columns={"z": "za"}); out = []
    for r2, label in (("WR1", "top wide receiver"), ("WR2", "second wide receiver"), ("WR", "third and later wide receivers"), ("TE1", "first tight end"), ("TE", "second and later tight ends")):
        y = a[a.role2 == r2]; m = q[["season", "week", "game_id", "team", "za"]].merge(y[["game_id", "team", "z", "role", "P_dk"]], on=["game_id", "team"]); m["wk"] = m.season * 100 + m.week
        by = {w: g for w, g in m.groupby("wk")}; lo, hi = boot(by.keys(), lambda ws: [np.corrcoef(*pd.concat([by[w] for w in ws])[["za", "z"]].values.T)[0, 1]], 300)
        out.append({"his": label, "pairs": int(len(m)), "avg_projection": round(float(m.P_dk.mean()), 1), "tie_real": round(float(np.corrcoef(m.za, m.z)[0, 1]), 3), "tie_real_90": [round(float(lo[0]), 3), round(float(hi[0]), 3)],
                    "tie_in_todays_table": round(float(np.mean([look(fits[str(s)]["corr"], "QB", r, True) for s, r in zip(m.season, m.role)])), 3), "tie_in_finer_table": round(float(np.mean([look(fits[str(s)]["corr2"], "QB", r2, True) for s in m.season])), 3)})
    return out


# ------------------------------------------------------------------------------------------------ 2. stack ceilings
def draw(curves, C, n, dst):
    """n simulated scores for a few players: curves (m x 13), tie matrix C (m x m). The app's rule: weaken every tie
    by 15% at a time until the matrix is usable."""
    m = len(curves); f = 1.0; L = None
    for _ in range(30):
        try:
            L = np.linalg.cholesky(np.where(np.eye(m) > 0, 1.0, f * C)); break
        except np.linalg.LinAlgError:
            f *= 0.85
    z = rng.standard_normal((n, m)); z = z @ L.T if L is not None else z
    v = at_prob(curves, ncdf(z.T)); lo = np.where(dst, -4.0, 0.0)[:, None]
    return np.maximum(v, lo), f


def groups(allp, fits, n=3000):
    a = allp.copy(); a["wk"] = a.season * 100 + a.week
    recs = []
    for (season, gid), g in a.groupby(["season", "game_id"]):
        teams = list(g.team.unique())
        if len(teams) != 2:
            continue
        for t in teams:
            mine, other = g[g.team == t], g[g.team != t]
            qb = mine[mine.pos == "QB"].sort_values("P_dk", ascending=False).head(1)
            pc = mine[mine.pos.isin(["WR", "TE"])].sort_values("P_dk", ascending=False); opc = other[other.pos.isin(["WR", "TE"])].sort_values("P_dk", ascending=False)
            rb = mine[mine.pos == "RB"].sort_values("P_dk", ascending=False).head(1); dst = mine[mine.pos == "DST"]
            if len(qb) and len(pc) >= 2 and len(opc) >= 1 and pc.P_dk.iloc[1] >= 6:
                recs.append({"season": season, "wk": int(qb.wk.iloc[0]), "gid": gid, "team": t, "qb": qb.index[0], "m1": pc.index[0], "m2": pc.index[1], "bb": opc.index[0], "rb": rb.index[0] if len(rb) else -1, "dst": dst.index[0] if len(dst) else -1})
    R = pd.DataFrame(recs)
    # the same roles taken from different games of the same week (teams two, four and six places along)
    R = R.sort_values(["wk", "gid", "team"]).reset_index(drop=True); R["k"] = R.groupby("wk").cumcount(); R["n"] = R.groupby("wk").k.transform("size")
    idx = {(w, k): i for i, (w, k) in enumerate(zip(R.wk, R.k))}
    def shifted(col, s):
        return [R[col].iloc[idx[(w, (k + s) % n_)]] if n_ >= 8 else -1 for w, k, n_ in zip(R.wk, R.k, R.n)]
    R["x1"], R["x2"], R["x3"] = shifted("m1", 2), shifted("m2", 4), shifted("bb", 6)
    kinds = [("Quarterback + top pass catcher", ["qb", "m1"], True), ("Quarterback + two pass catchers", ["qb", "m1", "m2"], True), ("Quarterback + one + the other team's top pass catcher", ["qb", "m1", "bb"], True),
             ("Quarterback + two + the other team's top pass catcher", ["qb", "m1", "m2", "bb"], True), ("Running back + his own defense", ["rb", "dst"], True),
             ("The same four roles from four different games", ["qb", "x1", "x2", "x3"], False)]
    P = a.P_dk.values; Y = a.dk.values; pos = a.pos.values; role = a.role.values; role2 = a.role2.values; team = a.team.values; seas = a.season.values
    cur = {}
    def curve_of(i):
        if i not in cur:
            cur[i] = np.asarray(M.curve(fits[str(seas[i])]["dist"][pos[i]], P[i]), float)
        return cur[i]
    out = []
    for label, cols, tied in kinds:
        rows = []
        for r in R.itertuples():
            ids = [getattr(r, c) for c in cols]
            if min(ids) < 0:
                continue
            cs = np.array([curve_of(i) for i in ids]); m = len(ids); C = np.zeros((m, m)); C2 = np.zeros((m, m)); corr = fits[str(r.season)]["corr"]; corr2 = fits[str(r.season)]["corr2"]
            if tied:
                for x in range(m):
                    for y in range(m):
                        if x != y:
                            C[x, y] = look(corr, role[ids[x]], role[ids[y]], team[ids[x]] == team[ids[y]]); C2[x, y] = look(corr2, role2[ids[x]], role2[ids[y]], team[ids[x]] == team[ids[y]])
            dst = np.array([pos[i] == "DST" for i in ids]); v, _ = draw(cs, C, n, dst); s = v.sum(0); v2, _ = draw(cs, C2, n, dst); s2 = v2.sum(0)
            vi, _ = draw(cs, np.zeros((m, m)), n, dst); si = vi.sum(0); act = float(sum(Y[i] for i in ids))
            rows.append((r.wk, act, float(sum(P[i] for i in ids)), *np.percentile(s, [15, 85, 95]), s.mean(), s.std(), *np.percentile(si, [85, 95]), si.std(), *np.percentile(s2, [85, 95]), s2.std()))
        G = pd.DataFrame(rows, columns=["wk", "act", "proj", "p15", "p85", "p95", "smean", "ssd", "i85", "i95", "isd", "f85", "f95", "fsd"])
        by = {w: g for w, g in G.groupby("wk")}
        def stat(ws):
            g = pd.concat([by[w] for w in ws]); return [(g.act < g.p15).mean() * 100, (g.act > g.p85).mean() * 100, (g.act > g.p95).mean() * 100, (g.act > g.i85).mean() * 100, (g.act > g.i95).mean() * 100, (g.act - g.smean).std(), (g.act > g.f85).mean() * 100, (g.act > g.f95).mean() * 100]
        lo, hi = boot(by.keys(), stat, 400); s0 = stat(list(by.keys()))
        out.append({"group": label, "groups": int(len(G)), "avg_projection": round(float(G.proj.mean()), 1), "avg_real": round(float(G.act.mean()), 1), "avg_simulated": round(float(G.smean.mean()), 1),
                    "below_floor_pct": round(s0[0], 1), "above_ceiling_pct": round(s0[1], 1), "above_ceiling_90": [round(float(lo[1]), 1), round(float(hi[1]), 1)], "above_95th_pct": round(s0[2], 1), "above_95th_90": [round(float(lo[2]), 1), round(float(hi[2]), 1)],
                    "above_ceiling_if_untied_pct": round(s0[3], 1), "above_95th_if_untied_pct": round(s0[4], 1), "swing_real": round(s0[5], 2), "swing_real_90": [round(float(lo[5]), 2), round(float(hi[5]), 2)],
                    "swing_simulated": round(float(np.sqrt((G.ssd ** 2).mean())), 2), "swing_if_untied": round(float(np.sqrt((G.isd ** 2).mean())), 2),
                    "finer_table": {"above_ceiling_pct": round(s0[6], 1), "above_ceiling_90": [round(float(lo[6]), 1), round(float(hi[6]), 1)], "above_95th_pct": round(s0[7], 1), "above_95th_90": [round(float(lo[7]), 1), round(float(hi[7]), 1)], "swing_simulated": round(float(np.sqrt((G.fsd ** 2).mean())), 2)}})
        print("  ", json.dumps(out[-1]), flush=True)
    return out


# ------------------------------------------------------------------------------------------------------ 3. lineups
VARIANTS = ["no stack", "QB + 1", "QB + 2", "QB + 1 and a bring-back", "QB + 2 and a bring-back", "bring-back only"]
USE = {"no stack": (0, 0, 0), "QB + 1": (1, 0, 0), "QB + 2": (1, 1, 0), "QB + 1 and a bring-back": (1, 0, 1), "QB + 2 and a bring-back": (1, 1, 1), "bring-back only": (0, 0, 1)}
BAND = (118.0, 138.0); TAU = float(os.environ.get("TAU", 5.0)); N_LINEUPS = int(os.environ.get("N_LINEUPS", 3000)); WORLDS = int(os.environ.get("WORLDS", 30))
DELTAS = np.arange(-3, 14.01, 0.25)


def week_lineups(w, rng):
    """Matched lineups for one week's Sunday-afternoon games. Returns a dict variant -> (lineups x 9) row numbers into w."""
    w = w.reset_index(drop=True); P = w.P_dk.values; pos = w.pos.values; game = pd.factorize(w.game_id)[0]; team = w.team.values
    if game.max() + 1 < 8:
        return None, w
    ok = (pos == "QB") | ((pos == "RB") & (P >= 6)) | ((pos == "WR") & (P >= 6)) | ((pos == "TE") & (P >= 4.5)) | (pos == "DST")
    qbs = [i for i in np.where(pos == "QB")[0] if P[i] == max(P[(pos == "QB") & (team == team[i])])]
    wt = np.exp(P / TAU); by = {p: np.where(ok & (pos == p))[0] for p in ("RB", "WR", "TE", "DST")}
    catch = {t: [i for i in np.argsort(-P) if team[i] == t and pos[i] in ("WR", "TE") and ok[i]][:3] for t in set(team)}
    opp = dict(zip(w.team, w.opp)); qcum = np.cumsum(wt[qbs]); out = {v: [] for v in VARIANTS}; tries = 0; blocked = np.zeros(game.max() + 1, bool)
    while len(out["no stack"]) < N_LINEUPS and tries < N_LINEUPS * 60:
        tries += 1
        q = qbs[int(np.searchsorted(qcum, rng.random() * qcum[-1]))]; mates, backs = catch.get(team[q], []), catch.get(opp[team[q]], [])
        if len(mates) < 2 or not backs:
            continue
        m1, m2 = rng.choice(mates, 2, replace=False); b = backs[int(rng.integers(0, len(backs)))]
        if sum(pos[i] == "TE" for i in (m1, m2, b)) > 1:
            continue
        blocked[:] = False; blocked[game[q]] = True; twins = []
        for s in (m1, m2, b):                       # a player of the same position and projection from another game
            arr = by[pos[s]]; c = arr[~blocked[game[arr]] & (np.abs(P[arr] - P[s]) <= 0.75)]
            if not len(c):
                break
            t = c[int(rng.integers(0, len(c)))]; twins.append(t); blocked[game[t]] = True
        if len(twins) < 3:
            continue
        free = lambda p: by[p][~blocked[game[by[p]]]]          # noqa: E731
        fill = []; te_in = any(pos[i] == "TE" for i in (m1, m2, b)); need = [("RB", 2), ("WR", 1) if te_in else ("TE", 1), ("DST", 1)]
        bad = False
        for p, k in need:
            c = free(p)
            if len(c) < k + (1 if p in ("RB", "WR") else 0):
                bad = True; break
            fill += list(rng.choice(c, k, replace=False, p=wt[c] / wt[c].sum()))
        if bad:
            continue
        c = np.array([i for i in np.concatenate([free("RB"), free("WR")]) if i not in fill])           # the FLEX spot
        if not len(c):
            continue
        fill.append(int(rng.choice(c, p=wt[c] / wt[c].sum())))
        base = P[q] + P[twins].sum() + P[fill].sum()
        if not (BAND[0] <= base <= BAND[1]):
            continue
        for v in VARIANTS:
            u = USE[v]; out[v].append([q, m1 if u[0] else twins[0], m2 if u[1] else twins[1], b if u[2] else twins[2], *fill])
    if len(out["no stack"]) < N_LINEUPS // 3:
        return None, w
    return {v: np.array(x, int) for v, x in out.items()}, w


def week_world(w, dist, corr, col, n, k=1.0):
    """n simulated versions of the week (players x n), the app's way: one tied draw per game, weakened until usable."""
    P = w.P_dk.values; pos = w.pos.values; role = w[col].values; team = w.team.values
    X = np.zeros((len(w), n)); fs = []
    for _, idx in w.groupby("game_id").indices.items():
        cs = np.array([curve_k(dist[pos[i]], P[i], k) for i in idx]); m = len(idx); C = np.zeros((m, m))
        for x in range(m):
            for y in range(m):
                if x != y:
                    C[x, y] = look(corr, role[idx[x]], role[idx[y]], team[idx[x]] == team[idx[y]])
        v, f = draw(cs, C, n, pos[idx] == "DST"); X[idx] = v; fs.append(f)
    return X, fs


SOURCES = [("real", "real results"), ("sim", "simulated, today's method"), ("sim2", "simulated, finer table of ties"), ("sim3", "simulated, finer table and corrected top-player curves")]
CUTS = (("top1", 99, "top 1% of the week's lineups"), ("top10", 90, "top 10%"), ("top01", 99.9, "top 0.1%"))


def rates(tot):
    """For one version of a week: each variant's share at or above each cut, and the unstacked lineup's share when
    points are added to its score."""
    pooled = np.concatenate(list(tot.values())); o = {}
    for name, pct, _ in CUTS:
        T = np.percentile(pooled, pct); o[name] = np.array([float((tot[v] >= T).mean()) for v in VARIANTS]); o[name + "_shift"] = np.array([float((tot["no stack"] + d >= T).mean()) for d in DELTAS])
    return o


def lineups(allp, fits, games):
    g = games[(games.weekday == "Sunday") & pd.to_numeric(games.gametime.astype(str).str.slice(0, 2), errors="coerce").between(12, 16)]
    a = allp[allp.game_id.isin(g.game_id)].copy(); a["wk"] = a.season * 100 + a.week
    weeks = {}; shrink = {"sim": [], "sim2": [], "sim3": []}; d10 = tables(allp, RANGES10)
    for wk, w in a.groupby("wk"):
        L, w = week_lineups(w, np.random.default_rng(1000 + int(wk)))
        if L is None:
            continue
        A = w.dk.values; P = w.P_dk.values; proj = {v: P[L[v]].sum(1) for v in VARIANTS}; real = {v: A[L[v]].sum(1) for v in VARIANTS}
        rec = {"n": len(L["no stack"]), "games": int(w.game_id.nunique()), "proj": {v: float(proj[v].mean()) for v in VARIANTS}, "pts": {v: float(real[v].mean()) for v in VARIANTS},
               "real": rates(real), "resid": {"real": {v: real[v] - proj[v] for v in VARIANTS}}}
        fy = fits[str(int(w.season.iloc[0]))]
        for src, dist, key, col, k in (("sim", fy["dist"], "corr", "role", 1.0), ("sim2", fy["dist"], "corr2", "role2", 1.0), ("sim3", d10[str(int(w.season.iloc[0]))], "corr2", "role2", 0.5)):
            X, fs = week_world(w, dist, fy[key], col, WORLDS, k); shrink[src] += fs; acc = None; res = {v: [] for v in VARIANTS}
            for s in range(WORLDS):
                tot = {v: X[:, s][L[v]].sum(1) for v in VARIANTS}; r = rates(tot); acc = r if acc is None else {k: acc[k] + r[k] for k in r}
                if s < 6:
                    for v in VARIANTS:
                        res[v].append(tot[v] - proj[v])
            rec[src] = {k: x / WORLDS for k, x in acc.items()}; rec["resid"][src] = {v: np.concatenate(x) for v, x in res.items()}
        weeks[wk] = rec; print("  week", wk, rec["n"], "lineups,", rec["games"], "games", flush=True)
    keys = list(weeks); nv = len(VARIANTS) - 1
    def worth(rate, curve):
        """Points added to the unstacked lineup's score that give the same chance."""
        c = np.maximum.accumulate(np.asarray(curve)); return float(np.interp(rate, c, DELTAS)) if c[-1] > c[0] else float("nan")
    def summary(ws, name):
        o = []
        for src, _ in SOURCES:
            r = np.mean([weeks[k][src][name] for k in ws], axis=0); curve = np.mean([weeks[k][src][name + "_shift"] for k in ws], axis=0)
            for i in range(1, nv + 1):
                o += [r[i] * 100, (r[i] - r[0]) * 100, worth(r[i], curve)]
            o.append(r[0] * 100)
        real_w = o[2:3 * nv:3]; n1 = 3 * nv + 1       # real worth minus simulated worth, for each simulation
        for j in range(1, len(SOURCES)):
            o += [x - y for x, y in zip(real_w, o[j * n1 + 2:j * n1 + 3 * nv:3])]
        return o
    out = {"weeks": len(keys), "seasons": sorted({k // 100 for k in keys}), "lineups_per_week": N_LINEUPS, "simulated_versions_per_week": WORLDS,
           "ties_weakened": {src: {"share_of_games_pct": round(float(np.mean(np.array(f) < 0.999)) * 100, 1), "average_factor": round(float(np.mean(f)), 3), "smallest": round(float(np.min(f)), 3)} for src, f in shrink.items()},
           "avg_projection": {v: round(float(np.mean([weeks[k]["proj"][v] for k in keys])), 2) for v in VARIANTS}, "avg_real_points": {v: round(float(np.mean([weeks[k]["pts"][v] for k in keys])), 2) for v in VARIANTS}}
    def pts(ws):
        return [float(np.mean([weeks[k]["pts"][v] - weeks[k]["pts"]["no stack"] for k in ws])) for v in VARIANTS[1:]]
    lo, hi = boot(keys, pts, 600); out["avg_real_points_against_no_stack"] = {v: {"points": round(pts(keys)[i], 2), "range_90": [round(float(lo[i]), 2), round(float(hi[i]), 2)]} for i, v in enumerate(VARIANTS[1:])}
    for name, _, label in CUTS:
        s0 = summary(keys, name); lo, hi = boot(keys, lambda ws: summary(ws, name), 600); res = {}; n1 = 3 * nv + 1
        for j, (src, slabel) in enumerate(SOURCES):
            off = j * n1; res[slabel] = {"no stack": {"rate_pct": round(s0[off + 3 * nv], 3)}}
            for i, v in enumerate(VARIANTS[1:]):
                res[slabel][v] = {"rate_pct": round(s0[off + 3 * i], 3), "against_no_stack": round(s0[off + 3 * i + 1], 3), "against_no_stack_90": [round(float(lo[off + 3 * i + 1]), 3), round(float(hi[off + 3 * i + 1]), 3)],
                                  "worth_points": round(s0[off + 3 * i + 2], 2), "worth_points_90": [round(float(lo[off + 3 * i + 2]), 2), round(float(hi[off + 3 * i + 2]), 2)]}
        for j, (_, slabel) in enumerate(SOURCES[1:]):
            off = len(SOURCES) * n1 + j * nv; res["real worth minus " + slabel] = {v: {"points": round(s0[off + i], 2), "range_90": [round(float(lo[off + i]), 2), round(float(hi[off + i]), 2)]} for i, v in enumerate(VARIANTS[1:])}
        out[label] = res
    # how far a lineup's score swings around its projection, and the top of that swing
    sw = {}
    for v in VARIANTS:
        def stat(ws, v=v):
            o = []
            for src, _ in SOURCES:
                r = np.concatenate([weeks[k]["resid"][src][v] for k in ws]); o += [r.std(), np.percentile(r, 95)]
            return o
        s0 = stat(keys); lo, hi = boot(keys, stat, 300)
        sw[v] = {slabel: {"swing": round(float(s0[2 * j]), 2), "swing_90": [round(float(lo[2 * j]), 2), round(float(hi[2 * j]), 2)], "95th_above_projection": round(float(s0[2 * j + 1]), 1), "95th_90": [round(float(lo[2 * j + 1]), 1), round(float(hi[2 * j + 1]), 1)]} for j, (_, slabel) in enumerate(SOURCES)}
    out["swing_around_projection"] = sw
    for season in sorted({k // 100 for k in keys}):
        ws = [k for k in keys if k // 100 == season]; s0 = summary(ws, "top1")
        out.setdefault("by_season_top1_real_rate_pct", {})[str(season)] = {"weeks": len(ws), "no stack": round(s0[3 * nv], 2), **{v: round(s0[3 * i], 2) for i, v in enumerate(VARIANTS[1:])}}
    return out


# -------------------------------------------------------------------------------------------- 4. top players' curves
TOP = {"QB": 20, "RB": 14, "WR": 16, "TE": 11}


def spread(allp, fits):
    u = rng.random((len(allp), 400)); base = {y: fits[y]["dist"] for y in fits}; more = tables(allp, RANGES10); out = []
    istop = np.zeros(len(allp), bool)
    for pos, lo in TOP.items():
        istop |= ((allp.pos == pos) & (allp.P_dk >= lo)).values
    skill = allp.pos.isin(list(TOP)).values
    for label, tabs, k in (("today: 7 ranges, curve stretched in proportion", base, 1.0), ("10 ranges, in proportion", more, 1.0), ("7 ranges, upper half widens with the square root", base, 0.5),
                           ("7 ranges, upper half does not widen", base, 0.0), ("10 ranges, upper half widens with the square root", more, 0.5)):
        cur = np.array([curve_k(tabs[str(s)][p], m, k) for s, p, m in zip(allp.season, allp.pos, allp.P_dk)])
        v = np.maximum(at_prob(cur, u), np.where(allp.pos.values == "DST", -4.0, 0.0)[:, None]); a = allp[["pos", "P_dk", "dk"]].copy()
        a["smean"] = v.mean(1); a["svar"] = v.var(1); a["s85"] = np.percentile(v, 85, axis=1); a["s95"] = np.percentile(v, 95, axis=1); a["s15"] = np.percentile(v, 15, axis=1)
        rec = {"rule": label}
        for name, g in [("top players", a[istop]), ("everyone else (QB, RB, WR, TE)", a[skill & ~istop])] + [(f"top {pos}", a[istop & (a.pos == pos).values]) for pos in TOP]:
            rs = float(np.sqrt(((g.dk - g.P_dk) ** 2).mean())); ss = float(np.sqrt((g.svar + (g.smean - g.P_dk) ** 2).mean()))
            rec[name] = {"player_games": int(len(g)), "avg_real": round(float(g.dk.mean()), 2), "avg_simulated": round(float(g.smean.mean()), 2), "simulated_spread_over_real": round(ss / rs, 3),
                         "above_ceiling_pct": round(float((g.dk > g.s85).mean()) * 100, 1), "above_95th_pct": round(float((g.dk > g.s95).mean()) * 100, 1), "below_floor_pct": round(float((g.dk < g.s15).mean()) * 100, 1)}
        out.append(rec); print("  ", json.dumps(rec), flush=True)
    return out


def main():
    parts = set((os.environ.get("PARTS") or "1,2,3,4").split(","))
    allp, fits = table(); allp = allp.reset_index(drop=True)
    print(len(allp), "player-games,", allp.groupby(["season", "week"]).ngroups, "weeks"); res = {}
    path = Path(__file__).with_name("stacks_real_results.json")
    if path.exists():
        res = json.loads(path.read_text())
    res["note"] = "Each season projected from the other five (model, outcome curves and ties). DraftKings scoring. No salaries."
    res["ties_by_left_out_season"] = {y: {k: {p: round(v, 3) for p, v in t.items() if p in ("QB|WR1", "QB|WR", "QB|TE", "QB|QB", "QB|RB", "DST|QB", "WR|WR1")} for k, t in fits[y]["corr"].items()} for y in fits}
    if "1" in parts:
        print("\n== 1. pairs"); res["pairs"] = pairs(allp, fits); res["quarterback_ties_by_receiver_rank"] = by_rank(allp, fits)
        for r in res["pairs"] + res["quarterback_ties_by_receiver_rank"]:
            print("  ", json.dumps(r))
    if "2" in parts:
        print("\n== 2. stack ceilings"); res["stack_ceilings"] = groups(allp, fits)
    if "4" in parts:
        print("\n== 4. top players' curves"); res["top_player_curves"] = {"top_means_projected_at_least": TOP, "rules": spread(allp, fits)}
    if "3" in parts:
        print("\n== 3. lineups"); games = pd.read_csv(os.environ.get("GAMES_CSV", CACHE / "games.csv"))
        res["lineups"] = lineups(allp, fits, games); print(json.dumps(res["lineups"], indent=1))
    path.write_text(json.dumps(res, indent=1))


if __name__ == "__main__":
    main()
