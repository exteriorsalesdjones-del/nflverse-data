"""When a game's total or spread moves: how much should that game's projections move? (Dec 7 2026)

Uses the app's own projection model (refresh/dfs.py, ridge on usage + line features), fitted walk-forward
(each test season projected by models fitted on earlier seasons only).
  1. Sensitivity: re-project every 2023-2026 player-game with the total 1 point higher, and with the team's
     spread 1 point better, and record the % change in DraftKings points by position. These are the numbers the
     page uses to adjust a game when its line moves.
  2. Does reality move that much? Actual / projected points by bands of the team's implied total.
  3. Direct check where opening lines are saved (2026 Week 11 and 13, DraftKings book): projections made with the
     opening line vs with the closing line, against what happened.
  CACHE=<nflverse folder with games.csv, players.parquet, stats_player_week_*.parquet, snap_counts_*.parquet>
  FEED_HIST=<odds_feed_history.json> FEED=<odds_feed.json> python3 research/line_moves/line_moves.py
"""
import json, os, sys
from pathlib import Path
import numpy as np, pandas as pd
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "refresh")); sys.path.insert(0, str(ROOT / "research"))
import dfs as D  # noqa: E402
import dfs_model as M  # noqa: E402

CACHE = Path(os.environ["CACHE"]); TEST = [2023, 2024, 2025, 2026]


def relines(df, dT=0.0, dS=0.0, total=None, spread=None):
    x = df.copy()
    if total is not None: x["total_line"] = total
    if spread is not None: x["spread_t"] = spread
    x["total_line"] = x.total_line + dT; x["spread_t"] = x.spread_t + dS
    x["implied"] = x.total_line / 2 + x.spread_t / 2
    if "opp_implied" in x: x["opp_implied"] = x.total_line / 2 - x.spread_t / 2
    for c, u in (("i_imp_touch", "ew4_touch"), ("i_imp_tgt", "ew4_tgt"), ("i_imp_att", "ew4_att")):
        if c in x and u in x: x[c] = x.implied * x[u].fillna(0)
    if "i_spread_car" in x and "ew4_car" in x: x["i_spread_car"] = x.spread_t * x.ew4_car.fillna(0)
    return x


def dk(grp, model, df, cv):
    pr = D.apply({"models": {grp: model}}, grp, df)
    if grp == "DST": return pr.dst.to_numpy()
    if grp == "K": return pr.kpts.to_numpy()
    return np.asarray(M.site_points(pr.fillna(0), "dk", cv))


def main():
    games = pd.read_csv(CACHE / "games.csv"); games = games[games.season.between(2020, 2026)]
    weekly = D.read_weekly(CACHE, range(2020, 2027)); players = pd.read_parquet(CACHE / "players.parquet")
    snaps = D.read_snaps(CACHE, range(2021, 2027), players)
    played = games[games.result.notna()]
    st, d, k = D.build(weekly, played, snaps)
    st = st[st.season >= 2021]; d = d[(d.season >= 2021) & d.dst.notna() & d.d_dst.notna()]; k = k[(k.season >= 2021) & k.k_ew.notna()]
    cv = json.load(open(ROOT / "refresh" / "dfs_model.json"))["yard_cv"]
    frames = {"QB": st[D.eligible(st, "QB")], "RB": st[D.eligible(st, "RB")], "WRTE": st[D.eligible(st, "WRTE")], "DST": d, "K": k}
    rows = []
    for Y in TEST:
        for g, df in frames.items():
            tr, te = df[df.season < Y], df[df.season == Y].reset_index(drop=True)
            if not len(te): continue
            m = M.fit(tr, D.FEATS[g], D.TARGETS[g])
            p0 = dk(g, m, te, cv); pT = dk(g, m, relines(te, dT=1), cv); pS = dk(g, m, relines(te, dS=1), cv)
            act = te.dst.to_numpy() if g == "DST" else te.kpts.to_numpy() if g == "K" else np.asarray(M.site_points(te[D.COMPONENTS].fillna(0), "dk", cv))
            pos = np.array(["DST"] * len(te)) if g == "DST" else np.array(["K"] * len(te)) if g == "K" else te.pos.to_numpy()
            out = pd.DataFrame({"season": Y, "week": te.week, "game_id": te.game_id, "team": te.team, "pos": pos, "P": p0, "dT": pT - p0, "dS": pS - p0, "act": act,
                                "implied": te.implied, "total": te.total_line, "spread": te.spread_t})
            out["grp"] = g; out["_m"] = [m] * len(out); out["_i"] = np.arange(len(te)); rows.append((g, Y, m, te, out))
    allp = pd.concat([r[4] for r in rows], ignore_index=True)
    res = {"sensitivity_pct_per_point": {}, "reality_by_implied": {}, "direct": {}}
    for pos, x in allp.groupby("pos"):
        x = x[x.P > 0.5]
        res["sensitivity_pct_per_point"][pos] = {"total": round(100 * x.dT.sum() / x.P.sum(), 2), "spread": round(100 * x.dS.sum() / x.P.sum(), 2), "n": int(len(x))}
    sk = allp[allp.pos.isin(["QB", "RB", "WR", "TE"]) & (allp.P > 3)].copy(); sk["band"] = pd.cut(sk.implied, [0, 17, 20, 23, 26, 29, 60])
    res["reality_by_implied"] = {str(b): {"n": int(len(x)), "actual_over_projected": round(float(x.act.sum() / x.P.sum()), 3)} for b, x in sk.groupby("band", observed=True)}
    # direct: opening vs closing line
    opens = {}
    for f in (os.environ.get("FEED_HIST"), os.environ.get("FEED")):
        if not f: continue
        j = json.load(open(f)); gl = j.get("games") or j.get("game_lines") or []
        for r in gl:
            if r.get("book") != "DraftKings" or not r.get("open_total") or not r.get("open_spread"): continue
            opens[r["game_id"]] = (float(r["open_total"]["line"]), -float(r["open_spread"]["home_line"]))   # home margin, nflverse sign
    gm = games.set_index("game_id"); det = []
    for g, Y, m, te, out in rows:
        if Y != 2026: continue
        mk = te.game_id.isin(opens.keys()) & te.game_id.isin(played.game_id)
        if not mk.any(): continue
        t2 = te[mk]; home = np.array([gm.loc[x, "home_team"] for x in t2.game_id]) == t2.team.to_numpy()
        ot = np.array([opens[x][0] for x in t2.game_id]); os_ = np.array([opens[x][1] for x in t2.game_id]); os_ = np.where(home, os_, -os_)
        pc = dk(g, m, t2, cv); po = dk(g, m, relines(t2, total=ot, spread=os_), cv)
        o2 = out[mk.to_numpy()]
        det.append(pd.DataFrame({"game_id": t2.game_id.to_numpy(), "pos": o2.pos.to_numpy(), "act": o2.act.to_numpy(), "P_close": pc, "P_open": po,
                                 "moveT": t2.total_line.to_numpy() - ot, "moveS": t2.spread_t.to_numpy() - os_}))
    if det:
        x = pd.concat(det, ignore_index=True); x = x[x.P_close > 3]; mv = x[(x.moveT.abs() >= 1) | (x.moveS.abs() >= 1)]
        res["direct"] = {"games_checked": int(x.game_id.nunique()), "player_games": int(len(x)), "games_moved_1plus": int(mv.game_id.nunique()), "player_games_moved": int(len(mv)),
                         "miss_open": round(float((mv.act - mv.P_open).abs().mean()), 3), "miss_close": round(float((mv.act - mv.P_close).abs().mean()), 3),
                         "moves": sorted({f"{a} total {b:+.1f} spread {c:+.1f}" for a, b, c in zip(mv.game_id, mv.moveT, mv.moveS)})}
    print(json.dumps(res, indent=1)); json.dump(res, open(Path(__file__).with_name("line_moves_results.json"), "w"), indent=1)


if __name__ == "__main__":
    main()
