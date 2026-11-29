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
print(f"\n{sum(res)} passed, {len(res) - sum(res)} failed"); sys.exit(0 if all(res) else 1)
