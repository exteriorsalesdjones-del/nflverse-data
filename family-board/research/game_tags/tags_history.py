"""Game tags checked against history (Dec 13 2026). Reads the public nflverse schedule file (games.csv, 1999-2026) and
answers, on regular seasons 2002-2025 (the current eight divisions):

  1. Division games: are they closer, lower scoring, harder for favorites or home teams than other games?
  2. Does refresh/race.py know every division game, and does its seeding give the real playoff field every season?
  3. Are the settings for a game's win chance (home field, spread of the margin, rating shrink) reasonable?
  4. The playoff race, replayed: before each week from Week 8 on, with only the games before that week known, how good
     were the playoff chances, and how did teams tagged "must win" do?

  python3 research/game_tags/tags_history.py <games.csv> [out.json] [sims]

Nothing here is used by the app; refresh/race.py is. The replay uses each week's closing spread for that week's games
(the app uses the spread posted at the time), and no spread for later weeks.
"""
import json, math, sys, time
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "refresh"))
import race as R

SRC = sys.argv[1]; OUT = sys.argv[2] if len(sys.argv) > 2 else None; N = int(sys.argv[3]) if len(sys.argv) > 3 else 4000
g = pd.read_csv(SRC)
reg = g[(g.game_type == "REG") & (g.season >= 2002) & (g.season <= 2025) & g.result.notna()].copy()
out = {"source": "nflverse schedules (games.csv)", "seasons": [2002, 2025], "games": int(len(reg))}
r4 = lambda x: None if x is None or (isinstance(x, float) and math.isnan(x)) else round(float(x), 4)


# ---------------------------------------------------------------- 1. division games
def closeness(x):
    lined = x[x.spread_line.notna() & (x.spread_line != 0) & (x.result != 0)]
    dog = lined[np.sign(lined.result - lined.spread_line) != 0]
    return {"games": int(len(x)), "avg_margin": r4(x.result.abs().mean()), "median_margin": r4(x.result.abs().median()),
            "one_score": r4((x.result.abs() <= 8).mean()), "within_3": r4((x.result.abs() <= 3).mean()), "avg_total": r4(x.total.mean()),
            "avg_spread": r4(x.spread_line.abs().mean()), "favorite_won": r4((np.sign(lined.spread_line) == np.sign(lined.result)).mean()),
            "home_won": r4((x.result > 0).mean()), "underdog_covered": r4((np.sign(dog.result - dog.spread_line) != np.sign(dog.spread_line)).mean()),
            "miss_vs_spread": r4((x.result - x.spread_line).abs().mean()),
            "under": r4((x.total < x.total_line).sum() / max(1, (x.total != x.total_line).sum()))}


def boot(x, f, n=2000, seed=7):
    """90% range of f(division) - f(other), resampling whole seasons."""
    rng = np.random.default_rng(seed); seasons = sorted(x.season.unique()); by = {s: x[x.season == s] for s in seasons}; v = []
    for _ in range(n):
        y = pd.concat([by[s] for s in rng.choice(seasons, len(seasons))])
        v.append(f(y[y.div_game == 1]) - f(y[y.div_game == 0]))
    return [r4(np.percentile(v, 5)), r4(np.percentile(v, 95))]


out["division"] = {}
for lab, lo in (("2002-2025", 2002), ("2015-2025", 2015)):
    x = reg[reg.season >= lo]
    out["division"][lab] = {"division": closeness(x[x.div_game == 1]), "other": closeness(x[x.div_game == 0]),
                            "difference_90": {"avg_margin": boot(x, lambda y: y.result.abs().mean()), "one_score": boot(x, lambda y: (y.result.abs() <= 8).mean()),
                                              "avg_total": boot(x, lambda y: y.total.mean()), "home_won": boot(x, lambda y: (y.result > 0).mean())}}
    d = out["division"][lab]
    print(f"\nDivision games, {lab}")
    for k in d["division"]:
        print(f"  {k:18s} division {d['division'][k]:>9}   other {d['other'][k]:>9}" + (f"   difference, 90% range {d['difference_90'][k]}" if k in d["difference_90"] else ""))

# ---------------------------------------------------------------- 2. the division map and the seeding
allreg = g[(g.game_type == "REG") & (g.season >= 2002)]
diff = int(((allreg.apply(lambda r: R.division_of(r.away_team, r.home_team) is not None, axis=1)) != (allreg.div_game == 1)).sum())


def rows(x, before_week=None, spread_week=None):
    return [dict(id=r.game_id, week=int(r.week), away=r.away_team, home=r.home_team, away_score=r.away_score, home_score=r.home_score,
                 spread=float(r.spread_line) if (spread_week is not None and r.week == spread_week and pd.notna(r.spread_line)) else None,
                 final=pd.notna(r.result) and (before_week is None or r.week < before_week)) for r in x.itertuples()]


made_actual, seeded_ok, misses = {}, 0, []
for season in range(2002, 2026):
    x = allreg[allreg.season == season]; seeds = R.seed_season(R.Season(rows(x), season)); spots = R.playoff_spots(season)
    po = g[(g.season == season) & (g.game_type != "REG")]; wc = po[po.game_type == "WC"]
    actual_wc = {(R.club(r.home_team), R.club(r.away_team)) for r in wc.itertuples()}
    teams_act = {R.club(t) for t in set(po.home_team) | set(po.away_team)}; made_actual[season] = teams_act
    pairs = [(1, 6), (2, 5), (3, 4)] if spots == 7 else [(2, 5), (3, 4)]
    pred_wc = {(s[a], s[b]) for s in seeds.values() for a, b in pairs}; byes = {t for s in seeds.values() for t in s[:(1 if spots == 7 else 2)]}
    good = pred_wc == actual_wc and byes == teams_act - {t for p in actual_wc for t in p}
    seeded_ok += good
    if not good: misses.append(season)
out["checks"] = {"division_map": {"games": int(len(allreg)), "differ_from_schedule_file": diff}, "seeding": {"seasons": 24, "field_byes_and_wildcard_matchups_reproduced": seeded_ok, "missed": misses}}
print(f"\nDivision map: {len(allreg)} games 2002-2026, {diff} differ from the schedule file's own flag")
print(f"Seeding: playoff field, byes and wild-card round matchups reproduced in {seeded_ok} of 24 seasons {misses or ''}")

# ---------------------------------------------------------------- 3. settings for one game's win chance
ll = lambda p, y: float(-(y * np.log(p) + (1 - y) * np.log(1 - p)).mean())
x = reg[reg.spread_line.notna() & (reg.result != 0)]; y = (x.result > 0).astype(float).values
out["settings"] = {"sigma_log_loss": {str(s): r4(ll(np.clip(R._ncdf(x.spread_line.values / s), 1e-6, 1 - 1e-6), y)) for s in (11, 12, 13, 13.5, 14, 15, 16)},
                   "home_margin": {"2002-2025": r4(reg.result.mean()), "2015-2025": r4(reg[reg.season >= 2015].result.mean()), "2021-2025": r4(reg[reg.season >= 2021].result.mean())}}
recs = []
for season in range(2002, 2026):
    xs = reg[reg.season == season].sort_values("week"); tot, n = {}, {}
    for wk, w in xs.groupby("week"):
        for r_ in w.itertuples():
            if wk >= 6 and r_.result != 0:
                recs.append((tot.get(r_.home_team, 0), n.get(r_.home_team, 0), tot.get(r_.away_team, 0), n.get(r_.away_team, 0), float(r_.result > 0), r_.spread_line))
        for r_ in w.itertuples():
            tot[r_.home_team] = tot.get(r_.home_team, 0) + r_.result; n[r_.home_team] = n.get(r_.home_team, 0) + 1
            tot[r_.away_team] = tot.get(r_.away_team, 0) - r_.result; n[r_.away_team] = n.get(r_.away_team, 0) + 1
A = np.array(recs, dtype=float); grid = {}
for k in (2, 4, 6, 8, 12):
    for h in (1.0, 1.5, 2.0, 2.5):
        e = A[:, 0] / (A[:, 1] + k) - A[:, 2] / (A[:, 3] + k) + h
        grid[f"k={k},hfa={h}"] = r4(ll(np.clip(R._ncdf(e / R.SIGMA), 1e-6, 1 - 1e-6), A[:, 4]))
out["settings"]["rating_log_loss_weeks_6_on"] = grid
out["settings"]["same_games"] = {"n": int(len(A)), "coin_flip": r4(math.log(2)), "home_field_only": r4(ll(np.full(len(A), R.win_chance(R.HFA)), A[:, 4])),
                                 "closing_spread": r4(ll(np.clip(R._ncdf(A[:, 5] / R.SIGMA), 1e-6, 1 - 1e-6), A[:, 4])), "used": f"k={R.RATING_K:g},hfa={R.HFA}"}
print("\nOne game's win chance (log loss, lower is better):", json.dumps(out["settings"], indent=1))

# ---------------------------------------------------------------- 4. the playoff race, replayed
VARIANTS = {"ratings": dict(rating_sd=R.RATING_SD), "ratings_fixed": dict(rating_sd=0.0), "coin_flip": dict(flat=True)}
rowsout = []; t0 = time.time()
for season in range(2002, 2026):
    x = allreg[allreg.season == season]; last = int(x.week.max())
    for wk in range(8, last + 1):
        res = {}
        for name, kw in VARIANTS.items():
            if name != "ratings" and season < 2015:      # the two comparison methods: 2015-2025 only (time)
                continue
            S = R.Season(rows(x, before_week=wk, spread_week=wk if name != "coin_flip" else None), season)
            tg = {}
            for k, gm in enumerate(S.games):
                if gm["week"] == wk:
                    tg[R.club(gm["away"])] = k; tg[R.club(gm["home"])] = k
            res[name] = (S, R.race(S, tg, N, R.SEED + season * 100 + wk, **kw))
        S, base = res["ratings"]
        for t, v in base.items():
            rec = {"season": season, "week": wk, "last_week": last, "team": t, "made": t in made_actual[season], "p": v["p"]}
            for name in ("ratings_fixed", "coin_flip"):
                if name in res: rec["p_" + name] = res[name][1][t]["p"]
            if v.get("p_win") is not None:
                gm = next(q for q in S.games if q["id"] == v["game"]); home = R.club(gm["home"]) == t
                d = (gm["home_score"] - gm["away_score"]) * (1 if home else -1); sp = gm["spread"]
                rec.update({"p_win": v["p_win"], "p_loss": v["p_loss"], "won": d > 0, "tie": d == 0, "margin": d,
                            "spread": None if sp is None else (sp if home else -sp), "home": home, "div": R.division_of(gm["away"], gm["home"]) is not None,
                            "opp": R.club(gm["away"] if home else gm["home"])})
            rowsout.append(rec)
    print(f"  replayed {season} ({time.time() - t0:.0f}s)", flush=True)
D = pd.DataFrame(rowsout)
if OUT: D.to_csv(str(OUT).replace(".json", "_rows.csv"), index=False)


def calib(p, y, edges=(0, .01, .05, .15, .30, .50, .70, .85, .95, .99, 1.0001)):
    b = []
    for lo, hi in zip(edges[:-1], edges[1:]):
        m = (p >= lo) & (p < hi)
        if m.sum(): b.append({"bin": f"{lo:.0%}-{min(hi, 1):.0%}", "n": int(m.sum()), "said": r4(p[m].mean()), "happened": r4(y[m].mean())})
    return b


y = D.made.astype(float).values
out["race"] = {"sims_per_week": N, "weeks": "8 to the last week", "team_weeks": int(len(D)),
               "brier": {"ratings (used)": r4(((D.p - y) ** 2).mean())}, "calibration": calib(D.p.values, y)}
m = D.p_coin_flip.notna() if "p_coin_flip" in D else None
if m is not None and m.any():
    ym = y[m.values]
    out["race"]["brier_2015_2025"] = {"n": int(m.sum()), "ratings (used)": r4(((D.p[m] - ym) ** 2).mean()), "ratings, no per-run movement": r4(((D.p_ratings_fixed[m] - ym) ** 2).mean()),
                                      "coin flip with home field": r4(((D.p_coin_flip[m] - ym) ** 2).mean()), "always the base rate": r4(((ym.mean() - ym) ** 2).mean())}
    out["race"]["calibration_no_movement_2015_2025"] = calib(D.p_ratings_fixed[m].values, ym)
P = D[D.p_win.notna() & ~D.tie.fillna(False).astype(bool)].copy(); P["won"] = P.won.astype(bool)
P["said"] = np.where(P.won, P.p_win, P.p_loss)
out["race"]["after_the_game"] = {"what": "the chance given for the result that happened (with a win for winners, with a loss for losers) against making the playoffs",
                                 "brier": r4(((P.said - P.made.astype(float)) ** 2).mean()), "calibration": calib(P.said.values, P.made.astype(float).values)}


def tag_table(P, lose_below, win_at_least):
    T = P[(P.p_loss < lose_below) & (P.p_win >= win_at_least)]
    if not len(T): return {"tagged": 0}
    L, W = T[~T.won], T[T.won]; S_ = T[T.spread.notna()]
    cov = S_[(S_.margin + 0 != S_.spread)]            # spread here is the team's own: positive = favored by
    covered = (cov.margin > cov.spread)
    opp_tag = T.merge(T[["season", "week", "team"]].rename(columns={"team": "opp"}), on=["season", "week", "opp"], how="inner")
    return {"tagged": int(len(T)), "per_season": r4(len(T) / T.season.nunique()), "by_week": {str(k): int(v) for k, v in T.groupby("week").size().items()},
            "avg_chance_with_win": r4(T.p_win.mean()), "avg_chance_with_loss": r4(T.p_loss.mean()),
            "won": int(T.won.sum()), "win_rate": r4(T.won.mean()), "expected_win_rate_from_spread": r4(np.mean([R.win_chance(s) for s in S_.spread])) if len(S_) else None,
            "favored": r4((S_.spread > 0).mean()) if len(S_) else None,
            "covered": int(covered.sum()), "not_covered": int((~covered).sum()), "cover_rate": r4(covered.mean()) if len(cov) else None,
            "winners_made_playoffs": [int(W.made.sum()), int(len(W)), r4(W.made.mean()) if len(W) else None],
            "losers_made_playoffs": [int(L.made.sum()), int(len(L)), r4(L.made.mean()) if len(L) else None],
            "both_teams_tagged_games": int(len(opp_tag) // 2), "division_game_share": r4(T["div"].mean())}


out["must_win"] = {"used": f"loss<{R.MUST_LOSS_BELOW}, win>={R.MUST_WIN_AT_LEAST}", "rules": {}}
for lb, wa in ((0.05, 0.15), (0.05, 0.10), (0.03, 0.15), (0.10, 0.25), (0.10, 0.15), (0.02, 0.10)):
    out["must_win"]["rules"][f"loss<{lb}, win>={wa}"] = tag_table(P, lb, wa)
t = out["must_win"]["rules"][f"loss<{R.MUST_LOSS_BELOW}, win>={R.MUST_WIN_AT_LEAST}"]
# cover rate range by resampling seasons
T = P[(P.p_loss < R.MUST_LOSS_BELOW) & (P.p_win >= R.MUST_WIN_AT_LEAST) & P.spread.notna()]; T = T[T.margin != T.spread]
rng = np.random.default_rng(11); ss = sorted(T.season.unique()); by = {s: T[T.season == s] for s in ss}; cv, wr = [], []
for _ in range(2000):
    yb = pd.concat([by[s] for s in rng.choice(ss, len(ss))]); cv.append((yb.margin > yb.spread).mean()); wr.append(yb.won.mean() - np.mean([R.win_chance(s) for s in yb.spread]))
out["must_win"]["cover_rate_90"] = [r4(np.percentile(cv, 5)), r4(np.percentile(cv, 95))]
out["must_win"]["win_rate_minus_spread_expectation_90"] = [r4(np.percentile(wr, 5)), r4(np.percentile(wr, 95))]
print("\nPlayoff chances replayed:", json.dumps(out["race"], indent=1))
print("\nMust win:", json.dumps(out["must_win"], indent=1))
if OUT:
    Path(OUT).write_text(json.dumps(out, indent=1)); print("wrote", OUT)
