"""DFS refresh code (refresh/dfs.py): scoring, the DraftKings salary file, the lobby import on simulated replies, and
the fitted model file. Run: python3 tests/test_dfs.py"""
import json, subprocess, sys, tempfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "refresh"))
import dfs as D  # noqa: E402

res = []
def check(n, ok, d=""):
    res.append(bool(ok)); print(("PASS " if ok else "FAIL ") + n + (f" — {d}" if d else ""))

line = {"pass_yds": 310, "pass_td": 2, "ints": 1, "rush_yds": 22, "rush_td": 1, "rec": 0, "rec_yds": 0, "rec_td": 0, "fum": 1, "two": 1}
check("DraftKings scoring of a stat line, 300-yard bonus included", abs(D.points(line, "dk") - (12.4 + 8 - 1 + 2.2 + 6 - 1 + 2 + 3)) < 1e-9, str(D.points(line, "dk")))
wr = {"rec": 7, "rec_yds": 104, "rec_td": 1, "fum": 0}
check("FanDuel gives half a point per catch and takes 2 for a lost fumble", abs(D.points(wr, "fd") - (3.5 + 10.4 + 6 + 3)) < 1e-9 and abs(D.points(wr, "dk") - (7 + 10.4 + 6 + 3)) < 1e-9 and D.points({"fum": 1}, "fd") == -2)
check("defense points-allowed tiers", [D.pa_points(x) for x in (0, 3, 6, 7, 13, 14, 20, 21, 27, 28, 34, 35, 50)] == [10, 7, 7, 4, 4, 1, 1, 0, 0, -1, -1, -4, -4])
check("kicker points: 3 under 40 yards, 4 from 40-49, 5 from 50", D.kick_points({"fg_made_30_39": 1, "fg_made_40_49": 1, "fg_made_50_59": 1, "pat_made": 2}) == 14)
# the page's scoring table must be the same as the one the model was fitted with
js = subprocess.run(["node", "-e", "const D=require('./artifact/dfs.js');console.log(JSON.stringify(D.SCORING))"], cwd=ROOT, capture_output=True, text=True).stdout
check("the page and the model use the same scoring tables", json.loads(js) == json.loads(json.dumps(D.SCORING)), js[:80])
rows = D.dk_slate_rows((ROOT / "tests" / "fixtures" / "dk_main.csv").read_text(encoding="utf-8"))
check("DraftKings salary file: every player row kept with ID, salary, team, game and status", len(rows) == 480 and rows[1][:6] == ["45061758", "Ja'Marr Chase", "WR", "WR/FLEX", 8900, "CIN"] and any(r[7] == "OUT" for r in rows), str(rows[1]))
# lobby import on simulated replies (no network)
lobby = {"DraftGroups": [{"DraftGroupId": 11, "ContestTypeId": 21, "GameTypeId": 1, "GameCount": 9, "StartDateEst": "2026-11-29T13:00:00.0000000", "DraftGroupTag": "Featured", "ContestStartTimeSuffix": None},
                         {"DraftGroupId": 12, "ContestTypeId": 96, "GameTypeId": 96, "GameCount": 1, "StartDateEst": "2026-11-29T20:20:00.0000000", "DraftGroupTag": "", "ContestStartTimeSuffix": " (LV @ CLE)"},
                         {"DraftGroupId": 13, "ContestTypeId": 51, "GameTypeId": 51, "GameCount": 9, "StartDateEst": "x", "DraftGroupTag": "", "ContestStartTimeSuffix": " (Tiers)"},
                         {"DraftGroupId": 14, "ContestTypeId": 21, "GameTypeId": 1, "GameCount": 2, "StartDateEst": "2026-11-30T20:15:00.0000000", "DraftGroupTag": "", "ContestStartTimeSuffix": " (Mon-Thu)"}],
         "Contests": [{"id": 1, "n": "Milly", "a": 20, "m": 100000, "nt": 5, "mec": 150, "po": 2500000.0, "dg": 11, "gameTypeId": 1, "attr": {"IsGuaranteed": "true"}},
                      {"id": 2, "n": "Double Up", "a": 5, "m": 100, "nt": 5, "mec": 1, "po": 900.0, "dg": 11, "gameTypeId": 1, "attr": {"IsDoubleUp": "true"}},
                      {"id": 3, "n": "Tiers thing", "a": 5, "m": 100, "nt": 5, "mec": 1, "po": 900.0, "dg": 13, "gameTypeId": 51, "attr": {}}]}
main_csv = (ROOT / "tests" / "fixtures" / "dk_main.csv").read_bytes(); sd_csv = (ROOT / "tests" / "fixtures" / "dk_showdown.csv").read_bytes(); calls = []
def get(url, timeout=45):
    calls.append(url)
    if "getcontests" in url: return json.dumps(lobby).encode()
    if "draftGroupId=11" in url: return main_csv
    if "draftGroupId=12" in url: return sd_csv
    raise OSError("refused")
tmp = Path(tempfile.mkdtemp())
doc = D.dk_fetch(tmp, get=get, sleep=lambda s: None, now=datetime(2026, 11, 29, 16, 0, tzinfo=timezone.utc))
check("DraftKings import: classic and showdown slates only, labelled, with their salary rows", [(s["id"], s["format"], s["label"], len(s["players"])) for s in doc["slates"]] == [(11, "classic", "Main", 480), (12, "showdown", "LV @ CLE", 100)], str([(s["id"], s["label"]) for s in doc["slates"]]))
check("DraftKings import: a slate whose salary file fails is reported, the others are kept", doc["failed"] == ["14: OSError"] and (tmp / "dfs_dk.json").exists())
c = {x["id"]: x for x in doc["contests"]}
check("DraftKings import: contests carry fee, field size, entry limit, prize pool and prize structure", set(c) == {1, 2} and c[1]["max_per_user"] == 150 and c[1]["kind"] == "tournament" and c[2]["kind"] == "double_up" and c[1]["fee"] == 20 and c[1]["slate"] == 11)
check("DraftKings import: only the DraftKings website is contacted, and never an account page", all(u.startswith("https://www.draftkings.com/") for u in calls) and not any("login" in u or "account" in u for u in calls))
# contests kept per slate: the biggest prize pools, plus every fee band and the cash games
big = [{"id": i, "fee": 1000, "prizes": 10_000_000 - i, "kind": "tournament"} for i in range(60)]
small = [{"id": 100 + i, "fee": f, "prizes": 1000 - i, "kind": k} for i, (f, k) in enumerate([(1, "tournament"), (3, "double_up"), (10, "tournament"), (50, "fifty_fifty"), (200, "h2h"), (0.25, "tournament")] * 4)]
kept = D.pick_contests(big + small, per_slate=40, per_band=2, cash=3)
ids = {c["id"] for c in kept}
fees = lambda lo, hi: sum(1 for c in kept if lo < c["fee"] <= hi)
check("DraftKings import: the 40 biggest prize pools plus the biggest of each fee band and the cash games, each once",
      set(range(40)) <= ids and fees(0, 5) >= 2 and fees(5, 25) >= 2 and fees(25, 100) >= 2 and fees(100, 500) >= 2 and len(ids) == len(kept)
      and sum(1 for c in kept if c["kind"] in D.CASH_KINDS) >= 3 and kept == sorted(kept, key=lambda c: -c["prizes"]), str(len(kept)))
try:
    D.dk_fetch(tmp, get=lambda u, timeout=45: json.dumps({"DraftGroups": [], "Contests": []}).encode(), sleep=lambda s: None); ok = False
except RuntimeError:
    ok = json.loads((tmp / "dfs_dk.json").read_text())["slates"][0]["id"] == 11
check("DraftKings import: an empty reply raises and leaves the previous file in place", ok)
m = json.loads((ROOT / "refresh" / "dfs_model.json").read_text())
check("model file: every group's features and coefficients line up", all(len(g["features"]) == len(g["mu"]) == len(g["sd"]) and all(len(t["b"]) == len(g["features"]) for t in g["targets"].values()) for g in m["models"].values()) and set(m["models"]) == {"QB", "RB", "WRTE", "DST", "K"})
check("model file: features are the ones the refresh builds", all(m["models"][g]["features"] == D.FEATS[g] and list(m["models"][g]["targets"]) == D.TARGETS[g] for g in D.FEATS))
t = m["test"]["holdout 2026"]["all"]
check("model file carries its own test results (holdout season) and outcome curves for both sites", t["player_games"] > 3000 and t["correlation"] > 0.55 and set(m["dist"]) >= {"dk", "fd", "yard_cv", "probs"} and len(m["dist"]["probs"]) == 13 and m["dist"]["probs"][3] == 0.15 and m["dist"]["probs"][9] == 0.85, json.dumps({k: t[k] for k in ("player_games", "correlation", "typical_miss")}))
check("floor and ceiling held on the season the model never saw (about 15% of results beyond each)", all(10 <= t[k] <= 20 for k in ("dk_above_ceiling_pct", "fd_above_ceiling_pct")) and all(t[k] <= 17 for k in ("dk_below_floor_pct", "fd_below_floor_pct")), f"below floor {t['dk_below_floor_pct']}%, above ceiling {t['dk_above_ceiling_pct']}%")
# ---- who starts at quarterback (the Week 12 2026 bug: a traded quarterback was dropped and an old starter projected)
st_ = D.site_starters({"fetched_at": "2026-11-29T16:00:00+00:00", "slates": [{"format": "classic", "games": 9, "players": rows}]}, now=datetime(2026, 11, 29, 17, 0, tzinfo=timezone.utc))
check("DraftKings salaries name the starter: Cousins for Minnesota (not the cheaper Murray), DeVito for New England (Maye is out)", st_.get("MIN") == "kirkcousins" and st_.get("NE") == "tommydevito" and st_.get("CIN") == "joeburrow", str({k: st_.get(k) for k in ("MIN", "NE", "CIN")}))
check("an old DraftKings import is not trusted for starters", D.site_starters({"fetched_at": "2026-11-20T16:00:00+00:00", "slates": [{"format": "classic", "games": 9, "players": rows}]}, now=datetime(2026, 11, 29, 17, 0, tzinfo=timezone.utc)) == {})
import pandas as pd
def season(with_dk, alpha_out=False, inj_weeks=None):
    """Two teams, three weeks played. QB B started for YYY, was traded to XXX and started XXX's last game; QB A started XXX's
    first two games and has the higher average. The slate lists B as 'removed' by his OLD team."""
    tmpc = Path(tempfile.mkdtemp()); outd = Path(tempfile.mkdtemp())
    wk = lambda pid, name, pos, week, team, **k: {"player_id": pid, "player_display_name": name, "position": pos, "season": 2026, "week": week, "season_type": "REG", "team": team, **k}
    rws = [wk("A", "Qb Alpha", "QB", 1, "XXX", attempts=40, passing_yards=300), wk("A", "Qb Alpha", "QB", 2, "XXX", attempts=40, passing_yards=300),
           wk("B", "Qb Bravo", "QB", 1, "YYY", attempts=30, passing_yards=220), wk("B", "Qb Bravo", "QB", 2, "YYY", attempts=30, passing_yards=220), wk("B", "Qb Bravo", "QB", 3, "XXX", attempts=33, passing_yards=240),
           wk("C", "Qb Charlie", "QB", 3, "YYY", attempts=28, passing_yards=200), wk("W", "Wr One", "WR", 1, "XXX", targets=8, receptions=5, receiving_yards=60), wk("W", "Wr One", "WR", 2, "XXX", targets=8, receptions=5, receiving_yards=60), wk("W", "Wr One", "WR", 3, "XXX", targets=8, receptions=5, receiving_yards=60)]
    pd.DataFrame(rws).fillna(0).to_parquet(tmpc / "stats_player_week_2026.parquet")
    pd.DataFrame({"pfr_id": ["x"], "gsis_id": ["x"]}).to_parquet(tmpc / "players.parquet")
    g = lambda w, sc: {"game_id": f"2026_{w:02d}_YYY_XXX", "season": 2026, "game_type": "REG", "week": w, "home_team": "XXX", "away_team": "YYY", "home_score": sc, "away_score": sc, "result": 0 if sc == sc else None, "spread_line": 1.0, "total_line": 44.0, "roof": "dome"}
    pd.DataFrame([g(1, 20), g(2, 20), g(3, 20), g(4, float("nan"))]).to_csv(tmpc / "games.csv", index=False)
    slate_ = {"week": 4, "games": [{"game_id": "2026_04_YYY_XXX", "away": "YYY", "home": "XXX", "kickoff_et": "2026-10-04T13:00", "spread_line": 1.0, "total_line": 44.0, "roof": "dome",
              "teams": [{"team": "XXX", "implied_points": 22.5, "candidates": [{"gsis_id": "A", "team": "XXX", "pos": "QB", "full_name": "Qb Alpha", "injury": "Out"}] if alpha_out else [], "removed": []}, {"team": "YYY", "implied_points": 21.5, "candidates": [], "removed": [{"player": "Qb Bravo", "gsis_id": "B", "why": "now with XXX"}]}]}]}
    (outd / "slate.json").write_text(json.dumps(slate_)); (outd / "meta.json").write_text(json.dumps({"season": 2026}))
    if inj_weeks:
        pd.DataFrame({"week": inj_weeks, "gsis_id": ["A"] * len(inj_weeks), "report_status": ["Out"] * len(inj_weeks)}).to_parquet(tmpc / "injuries_2026.parquet")
    if with_dk:
        (outd / "dfs_dk.json").write_text(json.dumps({"fetched_at": datetime.now(timezone.utc).isoformat(), "slates": [{"format": "classic", "games": 1, "players": [["1", "Qb Alpha", "QB", "QB", 5600, "XXX", "", "", 0], ["2", "Qb Bravo", "QB", "QB", 4000, "XXX", "", "", 0], ["3", "Qb Charlie", "QB", "QB", 5000, "YYY", "", "", 0]]}]}))
    return D.project(tmpc, outd)
d1 = season(False); q1 = {v["t"]: v["n"] for v in d1["players"].values() if v["p"] == "QB"}
check("a quarterback traded to a new team is projected for it (his OLD team's 'removed' note no longer drops him)", "Qb Bravo" in [v["n"] for v in d1["players"].values()], str(q1))
check("the starter is whoever threw the most passes in the team's most recent game, not an older higher average", q1.get("XXX") == "Qb Bravo" and any(x["n"] == "Qb Alpha" and x["why"] == "backup quarterback" for x in d1["no_projection"]), str(q1))
d2 = season(True); q2 = {v["t"]: v["n"] for v in d2["players"].values() if v["p"] == "QB"}
check("when DraftKings prices another quarterback as the starter, that is the one projected", q2.get("XXX") == "Qb Alpha" and d2["qb_starter_source"].get("XXX") == "DraftKings salaries", str(q2))
check("with no DraftKings file the source says so, and with no injury file the report week is unknown", d1["qb_starter_source"].get("XXX") == "most passes in the team's last game" and d1["inj_week"] is None and d2["inj_week"] is None, str(d1["qb_starter_source"]))
d3 = season(True, alpha_out=True, inj_weeks=[2, 3]); q3 = {v["t"]: v["n"] for v in d3["players"].values() if v["p"] == "QB"}
check("a DraftKings starter the injury report lists out is passed over, and the source label says exactly that, with the report's week", q3.get("XXX") == "Qb Bravo" and d3["qb_starter_source"].get("XXX") == "DraftKings prices Qb Alpha as the starter, but the injury report on hand (Week 3) lists him out" and d3["qb_starter_source"].get("YYY") == "DraftKings salaries", str(q3) + " " + str(d3["qb_starter_source"]))
# ---- one kicker per team (the Week 13 2026 bug: an inactive kicker and a backup were projected beside the real one)
def kickers(depth=True, roster=True):
    tmpc = Path(tempfile.mkdtemp()); outd = Path(tempfile.mkdtemp())
    kk = lambda pid, name, week, team, fg: {"player_id": pid, "player_display_name": name, "position": "K", "season": 2026, "week": week, "season_type": "REG", "team": team, "fg_made_30_39": fg, "pat_made": 2}
    rws = [kk("K1", "Kick One", w, "XXX", 2) for w in (1, 2, 3)] + [kk("K3", "Kick Three", w, "YYY", 1) for w in (2, 3)] + [kk("K4", "Kick Four", 1, "YYY", 3)]
    pd.DataFrame(rws).fillna(0).to_parquet(tmpc / "stats_player_week_2026.parquet")
    pd.DataFrame({"pfr_id": ["x"], "gsis_id": ["x"]}).to_parquet(tmpc / "players.parquet")
    g = lambda w, sc: {"game_id": f"2026_{w:02d}_YYY_XXX", "season": 2026, "game_type": "REG", "week": w, "home_team": "XXX", "away_team": "YYY", "home_score": sc, "away_score": sc, "result": 0 if sc == sc else None, "spread_line": 1.0, "total_line": 44.0, "roof": "dome"}
    pd.DataFrame([g(1, 20), g(2, 20), g(3, 20), g(4, float("nan"))]).to_csv(tmpc / "games.csv", index=False)
    if depth:   # newest chart: K2 (just signed, no kicks on file) ahead of K1 for XXX; an older chart had K1 first
        dc = [("2026-09-20T07:00:00Z", "XXX", "Kick One", "K1", 1), ("2026-10-01T07:00:00Z", "XXX", "Kick Two", "K2", 1), ("2026-10-01T07:00:00Z", "XXX", "Kick One", "K1", 2),
              ("2026-10-01T07:00:00Z", "YYY", "Kick Three", "K3", 1), ("2026-10-01T07:00:00Z", "YYY", "Kick Four", "K4", 2)]
        pd.DataFrame(dc, columns=["dt", "team", "player_name", "gsis_id", "pos_rank"]).assign(pos_abb="PK").to_parquet(tmpc / "depth_charts_2026.parquet")
    if roster:
        rr = [(4, "XXX", "K", "K1", "Kick One", "INA"), (4, "XXX", "K", "K2", "Kick Two", "ACT"), (4, "YYY", "K", "K3", "Kick Three", "ACT"), (4, "YYY", "K", "K4", "Kick Four", "ACT")]
        pd.DataFrame(rr, columns=["week", "team", "position", "gsis_id", "full_name", "status"]).to_parquet(tmpc / "roster_weekly_2026.parquet")
    slate_ = {"week": 4, "games": [{"game_id": "2026_04_YYY_XXX", "away": "YYY", "home": "XXX", "kickoff_et": "2026-10-04T13:00", "spread_line": 1.0, "total_line": 44.0, "roof": "dome",
              "teams": [{"team": "XXX", "implied_points": 22.5, "candidates": [], "removed": []}, {"team": "YYY", "implied_points": 21.5, "candidates": [], "removed": []}]}]}
    (outd / "slate.json").write_text(json.dumps(slate_)); (outd / "meta.json").write_text(json.dumps({"season": 2026}))
    return D.project(tmpc, outd)
k1 = kickers(); kp = {v["t"]: v for v in k1["k"].values()}; kb = {x["n"]: x["why"] for x in k1["no_projection"] if x["p"] == "K"}
check("one kicker per team: the depth chart's starter (a kicker new to the team gets the team's recent kicking), the others listed with the reason",
      len(k1["k"]) == 2 and kp["XXX"]["n"] == "Kick Two" and kp["XXX"].get("new") is True and kp["XXX"]["mean"] > 0 and kp["XXX"]["src"] == "depth chart" and kp["YYY"]["n"] == "Kick Three"
      and kb == {"Kick One": "not the kicker this week (depth chart)", "Kick Four": "not the kicker this week (depth chart)"}, str(kp) + " " + str(kb))
k2 = kickers(depth=False); kp2 = {v["t"]: v["n"] for v in k2["k"].values()}
check("no depth chart: the only active kicker on the week's roster, else whoever kicked for the team most recently", kp2 == {"XXX": "Kick Two", "YYY": "Kick Three"}, str(kp2))
k3 = kickers(depth=False, roster=False); kp3 = {v["t"]: v["n"] for v in k3["k"].values()}
check("no depth chart and no roster: one kicker per team, whoever kicked for it most recently", kp3 == {"XXX": "Kick One", "YYY": "Kick Three"} and all(v["src"] == "most recent kicker" for v in k3["k"].values()), str(kp3))
check("the report week is the newest one up to the slate's week: last week's until this week's is published", d3["inj_week"] == 3 and season(True, inj_weeks=[3, 4])["inj_week"] == 4 and season(True, inj_weeks=[3, 4, 5])["inj_week"] == 4, str(d3["inj_week"]))

# ---- high wind (Dec 6 2026): QB/WR/TE/K in open-air 15+ mph forecast wind counted at 85%, as the page does
gw = lambda mph, roof="outdoors": {"g": "x", "roof": roof, "weather": {"roof": "outdoor" if roof == "outdoors" else roof, "wind_mph": mph}}
check("high wind: QB, WR, TE and K cut to 85% at 15+ mph outdoors, RBs up to 110%, DST 105%; calmer games and retractable roofs left alone",
      [D.wind_keep(gw(18.2), p) for p in ("QB", "WR", "TE", "K", "RB", "DST")] == [0.85] * 4 + [1.10, 1.05] and D.wind_keep(gw(14.9), "QB") == 1.0
      and D.wind_keep(gw(15.0), "QB") == 0.85 and D.wind_keep(gw(22, "retractable"), "QB") == 1.0 and D.wind_keep(gw(None), "QB") == 1.0 and D.wind_keep(None, "QB") == 1.0)
gr = lambda mph, pct, sky="", roof="outdoors": {"g": "x", "roof": roof, "weather": {"roof": "outdoor" if roof == "outdoors" else roof, "wind_mph": mph, "precip_pct": pct, "sky": sky}}
check("bad weather: 70%+ rain or snow, or a moderate/heavy forecast, cuts to 85%; wind and wet 75%; RBs 110%; domes and roofs left alone",
      D.wind_keep(gr(5, 70), "QB") == 0.85 and D.wind_keep(gr(5, 69), "WR") == 1.0 and D.wind_keep(gr(5, 40, "Moderate Rain"), "TE") == 0.85
      and D.wind_keep(gr(5, 30, "Heavy Snow"), "K") == 0.85 and D.wind_keep(gr(5, 60, "Chance Light Snow"), "QB") == 1.0
      and D.wind_keep(gr(16, 90), "QB") == 0.75 and D.wind_keep(gr(16, 90), "RB") == 1.10 and D.wind_keep(gr(5, 80), "RB") == 1.10 and D.wind_keep(gr(16, 10), "RB") == 1.10
      and D.wind_keep(gr(5, 10), "RB") == 1.0 and D.wind_keep(gr(16, 90), "DST") == 1.05 and D.wind_keep(gr(5, 10), "DST") == 1.0 and D.wind_keep(gr(20, 95, "Rain", "dome"), "QB") == 1.0 and D.wind_keep(gr(20, 95, "Rain", "retractable"), "RB") == 1.0)
# ---- the weekly archive (salaries and the projection each player carried into his game) and grading against results
import math
UTC = timezone.utc
node = lambda expr: json.loads(subprocess.run(["node", "-e", f"const D=require('{ROOT / 'artifact' / 'dfs.js'}');const m=require('{ROOT / 'refresh' / 'dfs_model.json'}');console.log(JSON.stringify({expr}))"], capture_output=True, text=True, check=True).stdout)
comp = {"pass_yds": 262.0, "pass_td": 1.7, "ints": 0.7, "rush_yds": 71.0, "rush_td": 0.3, "rec": 0, "rec_yds": 0, "rec_td": 0, "fum": 0.2, "two": 0.05}
cvs = m["dist"]["yard_cv"]; js_pts = node(f"[D.points({json.dumps(comp)},'dk',m.dist.yard_cv),D.points({json.dumps(comp)},'fd',m.dist.yard_cv),D.outcomeCurve(m.dist.dk.WR,11.3),D.outcomeCurve(m.dist.fd.RB,0.4),D.outcomeCurve(m.dist.dk.QB,41)]")
py_pts = [D.mean_points(comp, "dk", cvs), D.mean_points(comp, "fd", cvs), D.curve(m["dist"]["dk"]["WR"], 11.3), D.curve(m["dist"]["fd"]["RB"], 0.4), D.curve(m["dist"]["dk"]["QB"], 41)]
flat = lambda v: [x for y in v for x in (y if isinstance(y, list) else [y])]
# (the page's erf is a 7-digit approximation, so projected points agree to about a millionth of a point; the curves agree exactly)
check("the archive computes projected points, floors and ceilings the same way the page does", all(abs(a - b) < 1e-5 for a, b in zip(flat(js_pts), flat(py_pts))) and all(abs(a - b) < 1e-9 for a, b in zip(flat(js_pts[2:]), flat(py_pts[2:]))) and len(flat(js_pts)) == len(flat(py_pts)) > 30, f"{py_pts[0]:.4f} vs {js_pts[0]:.4f}")
check("a projected stat line counts part of a yardage bonus (the chance of reaching it), an actual one all or nothing", D.points(comp, "dk") < D.mean_points(comp, "dk", cvs) < D.points(comp, "dk") + 3)

def week(tmp, games_started=()):
    """Two games in week 5: AAA@BBB Sunday 1 PM ET and CCC@DDD Monday night."""
    pj = {"generated_at": "2026-10-04T15:00:00+00:00", "season": 2026, "week": 5, "model": {"name": "t-model", "dist": m["dist"]},
          "games": [{"g": "2026_05_AAA_BBB", "away": "AAA", "home": "BBB", "kickoff_et": "2026-10-04T13:00"}, {"g": "2026_05_CCC_DDD", "away": "CCC", "home": "DDD", "kickoff_et": "2026-10-05T20:15"}],
          "players": {"q1": {"n": "Quinn Back", "t": "AAA", "p": "QB", "g": "2026_05_AAA_BBB", "c": comp}, "w1": {"n": "Wes Wideout", "t": "CCC", "p": "WR", "g": "2026_05_CCC_DDD", "c": {"rec": 5.2, "rec_yds": 68.0, "rec_td": 0.45}},
                      "w2": {"n": "Idle Ian", "t": "AAA", "p": "WR", "g": "2026_05_AAA_BBB", "c": {"rec": 2.0, "rec_yds": 22.0, "rec_td": 0.1}}},
          "dst": {"BBB": {"mean": 6.5, "g": "2026_05_AAA_BBB"}}, "k": {"k1": {"n": "Kip Kicker", "t": "DDD", "mean": 8.0, "g": "2026_05_CCC_DDD"}}}
    (tmp / "dfs.json").write_text(json.dumps(pj)); return pj
def slates(tmp, fetched, salary=6000):
    row = lambda i, n, pos, ro, sal, team, game, st="": [str(i), n, pos, ro, sal, team, game, st, 10.0]
    g1, g2 = "AAA@LAR 10/04/2026 01:00PM ET", "CCC@DDD 10/05/2026 08:15PM ET"
    doc = {"fetched_at": fetched, "slates": [{"id": 501, "site": "dk", "format": "classic", "label": "Main", "start_et": "2026-10-04T13:00", "players": [row(1, "Quinn Back", "QB", "QB", salary, "AAA", g1), row(2, "Ram Receiver", "WR", "WR/FLEX", 5000, "LAR", g1, "Q")]},
                                             {"id": 502, "site": "dk", "format": "showdown", "label": "CCC @ DDD", "start_et": "2026-10-05T20:15", "players": [row(3, "Wes Wideout", "WR", "CPT", 15000, "CCC", g2), row(4, "Wes Wideout", "WR", "FLEX", 10000, "CCC", g2)]}],
           "contests": [{"id": 9, "name": "Big One", "fee": 20, "field": 1000, "entered": 640, "max_per_user": 20, "prizes": 15000, "kind": "tournament", "slate": 501}, {"id": 8, "name": "Small", "fee": 1, "field": 10, "entered": 2, "max_per_user": 1, "prizes": 9, "kind": "double_up", "slate": 501}]}
    (tmp / "dfs_dk.json").write_text(json.dumps(doc))
ar = Path(tempfile.mkdtemp()); week(ar); slates(ar, "2026-10-04T15:00:00+00:00")
check("with no archive file on hand nothing is kept or graded and nothing is written (the published archive cannot be replaced by a shorter one)",
      D.archive(ar, now=datetime(2026, 10, 4, 15, 0, tzinfo=UTC)) is None and D.grade(ar, ar) is None and not (ar / D.ARCHIVE).exists() and not (ar / D.RESULTS).exists())
(ar / D.ARCHIVE).write_text(json.dumps({"version": 1, "weeks": {}, "slates": {}}))
d0 = D.archive(ar, now=datetime(2026, 10, 4, 15, 0, tzinfo=UTC)); A = json.loads((ar / D.ARCHIVE).read_text()); W = A["weeks"]["2026-05"]
check("before kickoff: every game's projections are kept with site points, floor and ceiling", d0["games_frozen"] == 2 and set(W["players"]) == {"q1", "w1", "w2", "DST:BBB", "k1"} and not any(g["late"] for g in W["games"].values())
      and abs(W["players"]["q1"][4] - round(D.mean_points(comp, "dk", cvs), 2)) < 1e-9 and W["players"]["q1"][5] < W["players"]["q1"][4] < W["players"]["q1"][6] and W["players"]["w1"][4] > W["players"]["w1"][7], str(W["players"]["q1"]))
check("slates: salaries kept without the duplicate captain rows, team codes matched to the stats', statuses and the biggest contests kept",
      [len(A["slates"][k]["players"]) for k in ("501", "502")] == [2, 1] and A["slates"]["501"]["players"][1] == ["Ram Receiver", "WR", "LA", 5000, 0, "Q", 10.0] and A["slates"]["502"]["players"][0][:4] == ["Wes Wideout", "WR", "CCC", 10000]
      and A["slates"]["501"]["players"][0] == ["Quinn Back", "QB", "AAA", 6000, 0, "", 10.0] and A["slates"]["501"]["cols"][-1] == "dk_avg"
      and A["slates"]["501"]["contests"][0][:4] == ["Big One", 20, 1000, 640], str(A["slates"]["501"]["players"]))
# Sunday 2 PM: the first game has kicked off. A later run (new numbers, new salaries) must leave it alone and still refresh Monday's game.
pj = week(ar); pj["generated_at"] = "2026-10-04T18:00:00+00:00"; pj["players"]["q1"]["c"] = dict(comp, pass_yds=10.0); pj["players"]["w1"]["c"] = {"rec": 9.0, "rec_yds": 120.0, "rec_td": 1.0}; (ar / "dfs.json").write_text(json.dumps(pj))
slates(ar, "2026-10-04T18:00:00+00:00", salary=1234)
d1 = D.archive(ar, now=datetime(2026, 10, 4, 18, 0, tzinfo=UTC)); A2 = json.loads((ar / D.ARCHIVE).read_text()); W2 = A2["weeks"]["2026-05"]
check("after kickoff a game's kept projections never change; games still to come take the newest numbers", d1["games_kept"] == 1 and d1["games_frozen"] == 1 and W2["players"]["q1"] == W["players"]["q1"] and W2["players"]["w1"][4] > W["players"]["w1"][4]
      and W2["games"]["2026_05_AAA_BBB"]["made_at"] == "2026-10-04T15:00:00+00:00" and W2["games"]["2026_05_CCC_DDD"]["made_at"] == "2026-10-04T18:00:00+00:00")
check("a slate that has locked keeps its last look before the lock; an open one is refreshed", d1["slates_kept"] == 1 and A2["slates"]["501"]["players"][0][3] == 6000 and A2["slates"]["501"]["seen_at"] == "2026-10-04T15:00:00+00:00" and A2["slates"]["502"]["seen_at"] == "2026-10-04T18:00:00+00:00")
late = Path(tempfile.mkdtemp()); week(late); (late / D.ARCHIVE).write_text(json.dumps({"version": 1, "weeks": {}, "slates": {}})); D.archive(late, now=datetime(2026, 10, 4, 18, 0, tzinfo=UTC))
check("a game first seen after its kickoff is kept once and marked late", {g[8:]: v["late"] for g, v in json.loads((late / D.ARCHIVE).read_text())["weeks"]["2026-05"]["games"].items()} == {"AAA_BBB": True, "CCC_DDD": False})

# results: Sunday's game is final with stats posted, Monday's has not been played
wkrow = lambda pid, name, pos, team, **k: {"player_id": pid, "player_display_name": name, "position": pos, "season": 2026, "week": 5, "season_type": "REG", "team": team, **k}
stats = [wkrow("q1", "Quinn Back", "QB", "AAA", attempts=35, passing_yards=310, passing_tds=2, passing_interceptions=1, rushing_yards=20, sack_fumbles_lost=1), wkrow("x9", "Unprojected Uri", "RB", "BBB", carries=20, rushing_yards=104, rushing_tds=1, receptions=3, receiving_yards=20),
         wkrow("d1", "Def One", "LB", "BBB", def_sacks=3, def_interceptions=1, fumble_recovery_opp=1, def_tds=1), wkrow("kb", "Bbb Kicker", "K", "BBB", fg_made_30_39=1, fg_made_50_59=1, pat_made=2)]
gc = Path(tempfile.mkdtemp()); pd.DataFrame(stats).fillna(0).to_parquet(gc / "stats_player_week_2026.parquet"); pd.DataFrame({"pfr_id": ["x"], "gsis_id": ["x"]}).to_parquet(gc / "players.parquet")
gm = lambda gid, w, a, h, as_, hs: {"game_id": gid, "season": 2026, "game_type": "REG", "week": w, "away_team": a, "home_team": h, "away_score": as_, "home_score": hs, "spread_line": 1.0, "total_line": 44.0, "roof": "dome"}
pd.DataFrame([gm("2026_05_AAA_BBB", 5, "AAA", "BBB", 17, 27), gm("2026_05_CCC_DDD", 5, "CCC", "DDD", float("nan"), float("nan"))]).to_csv(gc / "games.csv", index=False)
check("nothing is graded before the week's first kickoff", D.grade(gc, ar, now=datetime(2026, 10, 4, 12, 0, tzinfo=UTC))["weeks_graded"] == [])
g1 = D.grade(gc, ar, now=datetime(2026, 10, 5, 12, 0, tzinfo=UTC)); A3 = json.loads((ar / D.ARCHIVE).read_text()); W3 = A3["weeks"]["2026-05"]; R = W3["results"]
qb_dk = 310 * .04 + 3 + 8 - 1 + 2 - 1
check("grading: each site's points from the official stat line (bonus, half point per catch, fumbles), the defense from sacks, takeaways, scores and points allowed, the kicker by distance",
      g1 == {"weeks_graded": ["2026-05"], "games_graded": 1} and abs(R["q1"][4] - qb_dk) < 1e-9 and abs(R["q1"][5] - (qb_dk - 1)) < 1e-9 and R["x9"][4:] == [10.4 + 3 + 6 + 3 + 2.0, 10.4 + 3 + 6 + 1.5 + 2.0]
      and R["DST:BBB"][4] == 3 + 2 + 2 + 6 + 1 and R["kb"][4] == 3 + 5 + 2 and "w1" not in R and W3["games"]["2026_05_AAA_BBB"]["score"] == [17, 27] and "score" not in W3["games"]["2026_05_CCC_DDD"], str({k: v[4:] for k, v in R.items()}))
S5 = W3["summary"]
check("the report counts only projected players who played, lists the ones who did not, and never treats an unplayed game as a result",
      S5["games_graded"] == 1 and S5["games"] == 2 and S5["dk"]["n"] == 1 and S5["dk"]["dnp"] == 1 and S5["dk"]["by_pos"]["QB"]["avg_act"] == round(qb_dk, 2) and set(S5["dk"]["by_pos"]) == {"QB", "DST"} and S5["late_games"] == 0, json.dumps(S5["dk"]))
RD = json.loads((ar / D.RESULTS).read_text()); r0 = RD["weeks"][0]; byn = {r[0]: r for r in r0["players"]}
check("the page's results file: every graded player's points beside his kept projection (none for a player who was not projected), and which games are final",
      r0["week"] == 5 and r0["complete"] is False and byn["Quinn Back"][4:] == [round(qb_dk, 2), round(qb_dk - 1, 2), W["players"]["q1"][4], W["players"]["q1"][7]] and byn["Unprojected Uri"][6:] == [None, None] and "Wes Wideout" not in byn
      and r0["games"]["2026_05_AAA_BBB"]["score"] == [17, 27] and r0["cols"][:6] == D.RCOLS, str(byn["Quinn Back"]))
# Monday's game finishes; meanwhile the cache briefly lacks Sunday's stats (must not lose Sunday's results)
pd.DataFrame([wkrow("w1", "Wes Wideout", "WR", "CCC", targets=9, receptions=7, receiving_yards=101, receiving_tds=1), wkrow("k1", "Kip Kicker", "K", "DDD", fg_made_40_49=2, pat_made=1), wkrow("zz", "Qb Ddd", "QB", "DDD", attempts=30, passing_yards=200)]).fillna(0).to_parquet(gc / "stats_player_week_2026.parquet")
pd.DataFrame([gm("2026_05_AAA_BBB", 5, "AAA", "BBB", 17, 27), gm("2026_05_CCC_DDD", 5, "CCC", "DDD", 24, 20)]).to_csv(gc / "games.csv", index=False)
D.grade(gc, ar, now=datetime(2026, 10, 6, 12, 0, tzinfo=UTC)); W4 = json.loads((ar / D.ARCHIVE).read_text())["weeks"]["2026-05"]; RD2 = json.loads((ar / D.RESULTS).read_text())
check("a later run adds newly finished games and keeps the ones already graded", W4["results"]["q1"] == R["q1"] and W4["results"]["w1"][4] == 7 + 10.1 + 6 + 3 and W4["results"]["k1"][4] == 9 and W4["summary"]["games_graded"] == 2 and RD2["weeks"][0]["complete"] is True and W4["summary"]["dk"]["n"] == 2)
before = (ar / D.ARCHIVE).read_text(); D.grade(gc, ar, now=datetime(2026, 11, 20, 12, 0, tzinfo=UTC))
check("a week is left alone once its results have settled (ten days after its last kickoff)", json.loads((ar / D.ARCHIVE).read_text())["weeks"] == json.loads(before)["weeks"])
# ---- players back from missed games (run 10's finding; a flag on the page, no number)
import pandas as pd  # noqa: E402
def wk(pid, pos, team, season, week, yds):       # one stat line: rushing yards only (10 yards = 1 DraftKings point)
    return {"player_id": pid, "player_display_name": pid.upper(), "position": pos, "season": season, "week": week, "team": team, "season_type": "REG", "rushing_yards": yds}
lines = ([wk("a", "RB", "GB", 2026, w, 90) for w in (5, 6, 7, 8)]                       # averaged 9, last played Week 8
         + [wk("b", "WR", "GB", 2026, w, 90) for w in (8, 9, 11)]                       # played his team's last game
         + [wk("c", "RB", "GB", 2026, w, 20) for w in (5, 6, 7, 8)]                     # missed games, but averaged 2
         + [wk("d", "WR", "GB", 2025, w, 90) for w in (15, 16, 17)]                     # nothing this season
         + [wk("e", "TE", "GB", 2026, w, 90) for w in (7, 8, 9)]                        # no stat line since Week 9, but on the field in Week 11
         + [wk("f", "QB", "GB", 2026, w, 250) for w in (5, 6, 7, 8)]                    # a quarterback: not in the measured group
         + [wk("g", "RB", "CHI", 2026, w, 90) for w in (7, 8, 9)]                       # traded to GB after Week 9
         + [wk("h", "WR", "GB", 2026, 9, 150)]                                          # one game only: no average yet
         + [wk("i", "RB", "GB", 2026, w, 90) for w in (8, 9)] + [wk("i", "RB", "GB", 2026, 12, 90)])   # the slate week itself must not count
mw = pd.DataFrame(lines); msn = pd.DataFrame([{"pid": "e", "season": 2026, "week": 11, "snap": 0.4, "team": "GB", "pos": "TE", "name": "E"}])
gm = lambda w, h, a, done=True: {"game_type": "REG", "season": 2026, "week": w, "home_team": h, "away_team": a, "home_score": 20.0 if done else None, "away_score": 17.0 if done else None}
mg = pd.DataFrame([gm(w, "GB", "DET") for w in (5, 6, 7, 8, 9, 11)] + [gm(10, "CHI", "MIN"), gm(12, "GB", "CHI", done=False)] + [dict(gm(1, "GB", "DET"), game_type="POST")])   # GB's bye is Week 10
mteams = {k: "GB" for k in "abcdefghi"}
miss = D.missed_games(mw[mw.week < 12], msn, mg, mteams, 2026, 12)
check("missed games: a back who averaged 8+ and sat out his team's last two games is flagged with the week he last played (the bye is not a missed game)",
      miss.get("a") == {"n": 2, "last": 8, "avg": 9.0}, str(miss.get("a")))
check("missed games: not flagged when he played the team's last game, averaged under 8, has no game this season, has a single game, or is a quarterback",
      not any(k in miss for k in "bcdfh"), str(sorted(miss)))
check("missed games: an offensive snap counts as playing even with no stat line", "e" not in miss and D.missed_games(mw[mw.week < 12], msn.iloc[0:0], mg, mteams, 2026, 12).get("e") == {"n": 1, "last": 9, "avg": 9.0}, str(miss.get("e")))
check("missed games: a traded player is counted against the team he is on now", miss.get("g") == {"n": 1, "last": 9, "avg": 9.0}, str(miss.get("g")))
check("missed games: only finished games before the slate week count", miss.get("i") == {"n": 1, "last": 9, "avg": 9.0} and D.missed_games(mw[mw.week < 12], msn, mg, {}, 2026, 12) == {} and D.missed_games(mw.iloc[0:0], msn, mg, mteams, 2026, 12) == {}, str(miss.get("i")))
print(f"\n{sum(res)} passed, {len(res) - sum(res)} failed"); sys.exit(0 if all(res) else 1)
