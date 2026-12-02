"""Quarterbacks and injuries (agenda item 12): how often is the expected starter wrong, how often does a player the
builder would use not play, and how much of that do the free reports say in advance?
(research; nothing in the app uses it)

Free files, all from nflverse: weekly player stats and the schedule (the research cache), the weekly injury report
(final game status: Out, Doubtful, Questionable) and the weekly rosters (active, inactive, reserve, practice squad).

  PROP_CACHE=<research cache> INJ=<folder with injuries_*.parquet and roster_weekly_*.parquet> [GAMES_CSV=<fresh schedule>] \
      python3 research/starters_noshows.py            ->  research/starters_noshows_results.json

Part 1, quarterbacks. For every team and game 2021-2026: the quarterback who threw the most passes, against three
ways of naming him in advance:
  last game     whoever threw the most passes in the team's previous game
  + report      the same, skipping a quarterback listed Out or Doubtful or not on the active roster list (reserve,
                practice squad, released), then the next most-used quarterback of the last eight games
Part 2, the other players. Every quarterback, running back, receiver and tight end who played his team's previous game
and averaged 8+ PPR points over his last four games ("a player the builder would use"): did he play, by what the
report and the roster said that week. Played = has a stat line that week.
Part 3, a discount for Questionable players: their points as a share of their four-game average, fitted on 2021-2024
and checked on 2025-2026.
"""
import json, os
from pathlib import Path

import numpy as np
import pandas as pd

C = Path(os.environ.get("PROP_CACHE", ".data/prop_cache")); I = Path(os.environ.get("INJ", C))
SEASONS = list(range(2021, 2027))


def load():
    w = pd.concat([pd.read_parquet(C / f"stats_player_week_{y}.parquet") for y in [2020] + SEASONS if (C / f"stats_player_week_{y}.parquet").exists()], ignore_index=True)
    w = w[w.season_type == "REG"][["player_id", "player_display_name", "position", "season", "week", "team", "attempts", "fantasy_points_ppr"]].rename(columns={"player_id": "pid", "player_display_name": "name", "position": "pos", "fantasy_points_ppr": "pts"})
    g = pd.read_csv(os.environ.get("GAMES_CSV") or C / "games.csv"); g = g[(g.game_type == "REG") & g.home_score.notna() & g.season.between(2020, 2026)]
    tg = pd.concat([g.assign(team=g.home_team), g.assign(team=g.away_team)])[["season", "week", "team", "game_id"]].sort_values(["team", "season", "week"]).reset_index(drop=True)
    tg["n"] = tg.groupby("team").cumcount()
    inj = pd.concat([pd.read_parquet(I / f"injuries_{y}.parquet") for y in SEASONS], ignore_index=True); inj = inj[inj.game_type == "REG"]
    inj = inj.dropna(subset=["gsis_id"]).drop_duplicates(["season", "week", "gsis_id"], keep="last").set_index(["season", "week", "gsis_id"]).report_status.fillna("listed, no game status")
    ro = pd.concat([pd.read_parquet(I / f"roster_weekly_{y}.parquet", columns=["season", "week", "game_type", "gsis_id", "team", "status"]) for y in SEASONS], ignore_index=True); ro = ro[ro.game_type == "REG"]
    ro = ro.dropna(subset=["gsis_id"]).drop_duplicates(["season", "week", "gsis_id"], keep="last").set_index(["season", "week", "gsis_id"]).status
    return w, tg, inj, ro


def quarterbacks(w, tg, inj, ro):
    q = w[(w.pos == "QB") & (w.attempts.fillna(0) > 0)]
    by = {k: v.sort_values("attempts", ascending=False) for k, v in q.groupby(["season", "week", "team"])}
    rows = []
    for team, t in tg.groupby("team"):
        t = t.reset_index(drop=True)
        for i in range(1, len(t)):
            cur = t.loc[i]
            if cur.season < 2021:
                continue
            key = (cur.season, cur.week, team); act = by.get(key)
            if act is None:
                continue
            actual = act.iloc[0].pid; prev = by.get((t.loc[i - 1].season, t.loc[i - 1].week, team))
            last = prev.iloc[0].pid if prev is not None else None

            def off(pid):       # the free reports say he will not play
                return inj.get((cur.season, cur.week, pid)) in ("Out", "Doubtful") or ro.get((cur.season, cur.week, pid), "ACT") in ("RES", "DEV", "CUT", "RET", "EXE")

            adj = last if last is not None and not off(last) else None
            if adj is None:      # the next most-used quarterback of the team's last eight games who is not ruled out
                use = {}
                for j in range(max(0, i - 8), i):
                    p = by.get((t.loc[j].season, t.loc[j].week, team))
                    if p is not None:
                        for r in p.itertuples():
                            use[r.pid] = use.get(r.pid, 0) + r.attempts
                for pid in sorted(use, key=use.get, reverse=True):
                    if not off(pid):
                        adj = pid; break
            started_before = any((by.get((t.loc[j].season, t.loc[j].week, team)) is not None and by[(t.loc[j].season, t.loc[j].week, team)].iloc[0].pid == actual) for j in range(max(0, i - 8), i))
            rows.append({"season": int(cur.season), "week": int(cur.week), "team": team, "first_week": bool(cur.season != t.loc[i - 1].season), "last_ok": last == actual, "adj_ok": adj == actual, "adj_none": adj is None,
                         "last_flag": None if last is None else (inj.get((cur.season, cur.week, last)) or "not listed"), "last_roster": None if last is None else ro.get((cur.season, cur.week, last), "none"),
                         "actual_returning": bool(started_before), "actual_flag": inj.get((cur.season, cur.week, actual)) or "not listed"})
    d = pd.DataFrame(rows); m = d[~d.first_week]; out = {"team_games": int(len(m)), "last_game_rule_wrong": round(float(1 - m.last_ok.mean()), 4), "with_reports_wrong": round(float(1 - m.adj_ok.mean()), 4)}
    out["wrong_per_week_of_32_teams"] = {"last game": round(32 * (1 - m.last_ok.mean()), 2), "with reports": round(32 * (1 - m.adj_ok.mean()), 2)}
    miss = m[~m.last_ok]; out["of_the_last_game_misses"] = {"n": int(len(miss)), "old starter listed Out or Doubtful": round(float(miss.last_flag.isin(["Out", "Doubtful"]).mean()), 3),
                                                             "old starter off the active list (reserve, practice squad, released)": round(float(miss.last_roster.isin(["RES", "DEV", "CUT", "RET", "EXE"]).mean()), 3),
                                                             "old starter Questionable": round(float((miss.last_flag == "Questionable").mean()), 3),
                                                             "no report at all on the old starter": round(float(((~miss.last_flag.isin(["Out", "Doubtful", "Questionable"])) & (~miss.last_roster.isin(["RES", "DEV", "CUT", "RET", "EXE"]))).mean()), 3)}
    left = m[~m.adj_ok]; out["of_the_misses_left_with_reports"] = {"n": int(len(left)), "the real starter had started in the last eight games (a return)": round(float(left.actual_returning.mean()), 3),
                                                                    "the real starter had not (new starter)": round(float(1 - left.actual_returning.mean()), 3)}
    out["by_season_wrong_with_reports"] = {int(s): round(float(1 - x.adj_ok.mean()), 4) for s, x in m.groupby("season")}
    out["first_week_of_season_wrong (last game of the season before)"] = round(float(1 - d[d.first_week].last_ok.mean()), 3)
    return out, d


def others(w, tg, inj, ro):
    w = w[w.pos.isin(["QB", "RB", "WR", "TE"])].merge(tg[["season", "week", "team", "n"]], on=["season", "week", "team"], how="inner").sort_values(["pid", "season", "week"])
    w["base"] = w.groupby("pid").pts.transform(lambda x: x.rolling(4, min_periods=2).mean())
    nxt = tg.rename(columns={"season": "ns", "week": "nw"})[["team", "n", "ns", "nw"]].assign(n=lambda x: x.n - 1)
    c = w.merge(nxt, on=["team", "n"], how="inner")                         # the team's next game after a game he played
    c = c[(c.base >= 8) & (c.ns >= 2021) & (c.ns == c.season)]
    played = w.set_index(["pid", "season", "week"]).pts; played = played[~played.index.duplicated()]
    idx = list(zip(c.pid, c.ns, c.nw)); c["next_pts"] = [played.get(k) for k in idx]; c["played"] = c.next_pts.notna(); c["next_pts"] = c.next_pts.fillna(0.0)
    c["report"] = [inj.get((s, wk, p)) or "not listed" for p, s, wk in idx]; c["roster"] = [ro.get((s, wk, p), "none") for p, s, wk in idx]

    def group(r):
        if r.report in ("Out", "Doubtful"):
            return "listed Out or Doubtful"
        if r.roster in ("RES", "DEV", "CUT", "RET", "EXE", "TRD", "TRC"):
            return "off the active list (reserve, practice squad, released)"
        if r.report == "Questionable":
            return "listed Questionable"
        return "no flag"
    c["grp"] = c.apply(group, axis=1); out = {"player_weeks": int(len(c)), "did_not_play": round(float(1 - c.played.mean()), 4), "by_flag": {}, "by_flag_rb_wr_te": {}, "by_position": {}}
    for key, cc in (("by_flag", c), ("by_flag_rb_wr_te", c[c.pos != "QB"])):
        ns = cc[~cc.played]
        for gname, x in cc.groupby("grp"):
            out[key][gname] = {"n": int(len(x)), "share_of_all": round(len(x) / len(cc), 4), "played": round(float(x.played.mean()), 3), "points_vs_usual_all": round(float(x.next_pts.sum() / x.base.sum()), 3),
                               "points_vs_usual_when_played": round(float(x[x.played].next_pts.sum() / x[x.played].base.sum()), 3) if x.played.any() else None, "share_of_the_no_shows": round(len(x[~x.played]) / len(ns), 3)}
    out["rb_wr_te"] = {"player_weeks": int((c.pos != "QB").sum()), "did_not_play": round(float(1 - c[c.pos != "QB"].played.mean()), 4), "no_flag_no_shows_per_week": round(len(c[(c.pos != "QB") & (c.grp == "no flag") & ~c.played]) / c[["ns", "nw"]].drop_duplicates().shape[0], 2)}
    for pos, x in c.groupby("pos"):
        nf = x[x.grp == "no flag"]; qx = x[x.grp == "listed Questionable"]
        out["by_position"][pos] = {"n": int(len(x)), "did_not_play": round(float(1 - x.played.mean()), 4), "no_flag_did_not_play": round(float(1 - nf.played.mean()), 4), "questionable_n": int(len(qx)), "questionable_played": round(float(qx.played.mean()), 3) if len(qx) else None}
    nf = c[(c.grp == "no flag") & ~c.played]; out["no_flag_no_shows_roster_status"] = {k: int(v) for k, v in nf.roster.value_counts().items()}
    out["no_flag_no_shows_per_week"] = round(len(nf) / c[["ns", "nw"]].drop_duplicates().shape[0], 2); out["questionable_per_week"] = round(len(c[c.grp == "listed Questionable"]) / c[["ns", "nw"]].drop_duplicates().shape[0], 2)
    # Part 3: one discount for Questionable running backs, receivers and tight ends, fitted 2021-2024, checked 2025-2026.
    # The yardstick is the same four-game average scaled the way it should be for a player with no flag (so the test
    # asks only what the Questionable tag adds).
    cc = c[c.pos != "QB"]; nfp = cc[(cc.grp == "no flag") & (cc.ns <= 2024)]; f0 = float((nfp.next_pts * nfp.base).sum() / (nfp.base ** 2).sum())
    q = cc[cc.grp == "listed Questionable"]; tr, te = q[q.ns <= 2024], q[q.ns >= 2025]; f = float((tr.next_pts * tr.base).sum() / (tr.base ** 2).sum())
    rng = np.random.default_rng(12); e0 = (te.next_pts - f0 * te.base) ** 2; e1 = (te.next_pts - f * te.base) ** 2; gain = 1 - e1.sum() / e0.sum()
    boots = []; weeks = te[["ns", "nw"]].drop_duplicates().values; j = pd.MultiIndex.from_arrays([te.ns, te.nw])
    for _ in range(2000):
        pick = weeks[rng.integers(len(weeks), size=len(weeks))]; k = pd.MultiIndex.from_arrays([pick[:, 0], pick[:, 1]])
        cnt = pd.Series(1, index=k).groupby(level=[0, 1]).sum().reindex(j).fillna(0).values; boots.append(1 - (e1.values * cnt).sum() / (e0.values * cnt).sum())
    out["questionable_discount_rb_wr_te"] = {"fit_no_flag_2021_2024": round(f0, 3), "fit_questionable_2021_2024": round(f, 3), "discount": round(f / f0, 3), "train_n": int(len(tr)), "test_n": int(len(te)),
                                             "test_squared_error_removed": round(float(gain), 4), "test_90pct_range": [round(float(np.percentile(boots, 5)), 4), round(float(np.percentile(boots, 95)), 4)],
                                             "test_points_vs_no_flag_level": round(float(te.next_pts.sum() / (f0 * te.base.sum())), 3), "test_played": round(float(te.played.mean()), 3),
                                             "by_season_points_vs_no_flag_level": {int(y): round(float(x.next_pts.sum() / (f0 * x.base.sum())), 3) for y, x in q.groupby("ns")}}
    return out, c


def absent(w, tg, inj, ro):
    """Part 4: a running back, receiver or tight end who averaged 8+ points and then missed his team's games. For each
    later game of that team in the same season, until he plays again: what the reports said, and whether he played."""
    rteam = pd.concat([pd.read_parquet(I / f"roster_weekly_{y}.parquet", columns=["season", "week", "game_type", "gsis_id", "team"]) for y in SEASONS], ignore_index=True)
    rteam = rteam[rteam.game_type == "REG"].dropna(subset=["gsis_id"]).drop_duplicates(["season", "week", "gsis_id"], keep="last").set_index(["season", "week", "gsis_id"]).team
    w = w[w.pos.isin(["RB", "WR", "TE"])].merge(tg[["season", "week", "team", "n"]], on=["season", "week", "team"], how="inner").sort_values(["pid", "season", "week"])
    w["base"] = w.groupby("pid").pts.transform(lambda x: x.rolling(4, min_periods=2).mean()); w = w[w.season >= 2021]
    pts = w.set_index(["pid", "season", "week"]).pts; pts = pts[~pts.index.duplicated()]; sched = {t: x.reset_index(drop=True) for t, x in tg.groupby("team")}; rows = []
    for r in w[w.base >= 8].itertuples():
        t = sched[r.team]; later = t[(t.season == r.season) & (t.n > r.n)].head(6)
        for gap, k in enumerate(later.itertuples()):
            key = (k.season, k.week, r.pid); pk = (r.pid, k.season, k.week); played = pk in pts.index; rep_ = inj.get(key) or "not listed"; st = ro.get(key, "none"); rt = rteam.get(key)
            last_wk = later.iloc[gap - 1] if gap else None; out_before = bool(gap) and inj.get((last_wk.season, last_wk.week, r.pid)) == "Out"
            grp = "listed Out or Doubtful" if rep_ in ("Out", "Doubtful") else "off the active list" if st in ("RES", "DEV", "CUT", "RET", "EXE", "TRD", "TRC") else "with another team or on no roster" if (rt is None or rt != r.team) else "listed Questionable" if rep_ == "Questionable" else "no flag"
            rows.append({"gap": gap, "grp": grp, "played": played, "pts": float(pts.get(pk, 0.0)), "base": r.base, "out_before": out_before})
            if played:
                break
    a = pd.DataFrame(rows); out = {}
    for gap, x in a.groupby(a.gap.clip(upper=3)):
        nf = x[x.grp == "no flag"]; qx = x[x.grp == "listed Questionable"]
        out[{0: "played his team's last game", 1: "missed 1 game", 2: "missed 2 games", 3: "missed 3 or more"}[int(gap)]] = {
            "player_weeks": int(len(x)), "share_with_no_flag": round(len(nf) / len(x), 3), "no_flag_n": int(len(nf)), "no_flag_played": round(float(nf.played.mean()), 3) if len(nf) else None,
            "no_flag_points_vs_usual": round(float(nf.pts.sum() / nf.base.sum()), 3) if len(nf) else None, "questionable_n": int(len(qx)), "questionable_played": round(float(qx.played.mean()), 3) if len(qx) else None,
            "questionable_points_vs_usual": round(float(qx.pts.sum() / qx.base.sum()), 3) if len(qx) else None}
    ob = a[a.out_before & ~a.grp.isin(["off the active list", "with another team or on no roster"])]       # listed Out the week before, still on the team
    out["listed Out the week before (still on the team)"] = {"n": int(len(ob)), "played": round(float(ob.played.mean()), 3), "points_vs_usual": round(float(ob.pts.sum() / ob.base.sum()), 3),
                                                             "this_week": {g: {"n": int(len(x)), "played": round(float(x.played.mean()), 3)} for g, x in ob.groupby("grp")}}
    return out


def main():
    w, tg, inj, ro = load(); qb, d = quarterbacks(w, tg, inj, ro); ot, c = others(w, tg, inj, ro)
    out = {"seasons": "2021-2026 regular season", "quarterbacks": qb, "players_the_builder_would_use": ot, "after_missing_games_rb_wr_te": absent(w, tg, inj, ro)}
    Path(__file__).with_name("starters_noshows_results.json").write_text(json.dumps(out, indent=1)); print(json.dumps(out, indent=1))


if __name__ == "__main__":
    main()
