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
def season(with_dk):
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
              "teams": [{"team": "XXX", "implied_points": 22.5, "candidates": [], "removed": []}, {"team": "YYY", "implied_points": 21.5, "candidates": [], "removed": [{"player": "Qb Bravo", "gsis_id": "B", "why": "now with XXX"}]}]}]}
    (outd / "slate.json").write_text(json.dumps(slate_)); (outd / "meta.json").write_text(json.dumps({"season": 2026}))
    if with_dk:
        (outd / "dfs_dk.json").write_text(json.dumps({"fetched_at": datetime.now(timezone.utc).isoformat(), "slates": [{"format": "classic", "games": 1, "players": [["1", "Qb Alpha", "QB", "QB", 5600, "XXX", "", "", 0], ["2", "Qb Bravo", "QB", "QB", 4000, "XXX", "", "", 0], ["3", "Qb Charlie", "QB", "QB", 5000, "YYY", "", "", 0]]}]}))
    return D.project(tmpc, outd)
d1 = season(False); q1 = {v["t"]: v["n"] for v in d1["players"].values() if v["p"] == "QB"}
check("a quarterback traded to a new team is projected for it (his OLD team's 'removed' note no longer drops him)", "Qb Bravo" in [v["n"] for v in d1["players"].values()], str(q1))
check("the starter is whoever threw the most passes in the team's most recent game, not an older higher average", q1.get("XXX") == "Qb Bravo" and any(x["n"] == "Qb Alpha" and x["why"] == "backup quarterback" for x in d1["no_projection"]), str(q1))
d2 = season(True); q2 = {v["t"]: v["n"] for v in d2["players"].values() if v["p"] == "QB"}
check("when DraftKings prices another quarterback as the starter, that is the one projected", q2.get("XXX") == "Qb Alpha" and d2["qb_starter_source"].get("XXX") == "DraftKings salaries", str(q2))
print(f"\n{sum(res)} passed, {len(res) - sum(res)} failed"); sys.exit(0 if all(res) else 1)
