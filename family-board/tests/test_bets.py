"""Player props page data (refresh/bets.py).  Run: python tests/test_bets.py"""
import json
import os
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "refresh"))
os.environ.setdefault("FB_OUT", tempfile.mkdtemp())
import bets as B  # noqa: E402

res = []


def check(name, cond):
    res.append(bool(cond)); print(("ok  " if cond else "FAIL"), name)


# chances
check("poisson over 4.5 with mean 4.5 is about 47%", abs(B.pois_sf(4.5, 4.5) - 0.4679) < 1e-3)
check("gamma: line far below the mean is near certain", B.gamma_sf(10, 100, 0.3) > 0.999)
check("gamma: line at the mean is a little under 50% (right skew)", 0.4 < B.gamma_sf(60, 60, 0.7) < 0.5)
check("model chance needs a projection", B.model_chance({}, "rec_yds", 40.5) is None)
check("pass completions use 64% of projected attempts", abs(B.model_chance({"opp": {"att": 35}}, "pass_cmp", 21.5) - round(B.gamma_sf(21.5, 35 * 0.64, 0.22), 4)) < 1e-9)
check("names: suffixes and punctuation dropped", B.norm("D.J. Moore Jr.") == "dj moore" and B.norm("Amon-Ra St. Brown") == "amonra st brown")
check("sharp chance: sharp book's own when same number", B.sharp_over({"l": 4.5, "rl": 4.5, "rf": 0.55, "f": 0.5}) == 0.55)
check("sharp chance: references' chance at this number otherwise", B.sharp_over({"l": 4.5, "rl": 5.5, "rf": 0.4, "f": 0.5}) == 0.5)

# merging FanDuel and DraftKings rows
rows = [
    {"w": 13, "g": "G1", "p": "A Player", "fid": "1", "id": "00-1", "s": "rec_yds", "b": "DK", "l": 40.5, "o": -110, "u": -110, "f": 0.5, "fn": 2, "rb": "Pinnacle", "rl": 40.5, "rf": 0.52, "at": "2026-12-06T16:00:00+00:00"},
    {"w": 13, "g": "G1", "p": "A Player", "fid": "1", "id": "00-1", "s": "rec_yds", "b": "FD", "l": 40.5, "o": 100, "u": -125, "f": 0.51, "fn": 3, "at": "2026-12-06T17:00:00+00:00"},
    {"w": 13, "g": "G1", "p": "B Guy", "fid": "2", "id": None, "s": "rec", "b": "DK", "l": 3.5, "o": 120, "u": -150, "f": None, "fn": 0, "at": "2026-12-06T16:00:00+00:00"},
    {"w": 12, "g": "G0", "p": "Old", "fid": "3", "id": "00-3", "s": "rec", "b": "DK", "l": 3.5, "o": 120, "u": -150, "f": 0.4, "fn": 2},
]
dfs = {"00-1": {"n": "A Player", "t": "KC", "p": "WR", "g": "G1", "c": {"rec_yds": 55, "rec": 4.4}},
       "00-2": {"n": "B Guy", "t": "KC", "p": "TE", "g": "G1", "c": {"rec": 3.0}}}
m = B.merge_props(rows, 13, dfs, {})
check("one row per game, player, stat and line; other weeks left out", len(m) == 2)
a = next(r for r in m if r["id"] == "00-1")
check("better price kept on each side", a["over"] == {"a": 100, "b": "FD"} and a["under"] == {"a": -110, "b": "DK"})
check("fair chance from the most references", a["f"] == 0.51 and a["fn"] == 3)
check("sharp book's line kept", a["rb"] == "Pinnacle" and a["rf"] == 0.52)
check("player without an id matched by name in that game", next(r for r in m if r["fid"] == "2")["id"] == "00-2")

# build: archive keeps pre-kickoff chances, stats and the check
d = Path(tempfile.mkdtemp())
games = [{"game_id": "G1", "week": 13, "kickoff_et": "2026-12-06T13:00", "status": "scheduled"}]
(d / "odds_feed_history.json").write_text(json.dumps({"props": rows}))
(d / "slate.json").write_text(json.dumps({"week": 13}))
(d / "games.json").write_text(json.dumps(games))
(d / "dfs.json").write_text(json.dumps({"week": 13, "players": dfs}))
csv = d / "stats.csv"
csv.write_text("season_type,game_id,player_id,player_display_name,week,receptions,receiving_yards,rushing_yards,carries,passing_yards,attempts,completions,passing_tds\n"
               "REG,G1,00-1,A Player,13,6,72,0,0,0,0,0,0\nREG,G1,00-2,B Guy,13,2,15,0,0,0,0,0,0\n")
before = datetime(2026, 12, 6, 12, 0, tzinfo=timezone.utc)
doc = B.build(d, csv, before)
check("first run without bets.json says the archive starts again", doc["notes"] and "not fetched" in doc["notes"][0])
check("model chance shown before kickoff", all(r["model"] is not None for r in doc["props"]))
check("archive holds what was shown", len(doc["archive"]) == 2 and all(v["w"] == 13 for v in doc["archive"].values()))
check("no stats for a game not final", doc["stats"] == {} and doc["checks"]["props"]["n"] == 0)
k = a["k"]; shown = doc["archive"][k]["model"]
(d / "bets.json").write_text(json.dumps(doc))
games[0]["status"] = "final"; (d / "games.json").write_text(json.dumps(games))
dfs["00-1"]["c"]["rec_yds"] = 5   # a projection that changed after kickoff
(d / "dfs.json").write_text(json.dumps({"week": 13, "players": dfs}))
after = datetime(2026, 12, 7, 12, 0, tzinfo=timezone.utc)
doc2 = B.build(d, csv, after)
check("after kickoff the pre-kickoff model chance is kept", doc2["archive"][k]["model"] == shown and next(r for r in doc2["props"] if r["k"] == k)["model"] == shown)
check("stats published for final games, in stat_keys order", doc2["stats"]["G1"]["00-1"][doc2["stat_keys"].index("rec_yds")] == 72)
c = doc2["checks"]["props"]
check("check grades rows with a sharp chance (the one without is left out)", c["n"] == 1 and c["games"] == 1 and c["thin"])
check("check reports model and coin", "model" in c["log_loss"] and "model_vs_sharp" in c)
check("a fetched bets.json gives no note", doc2["notes"] == [])

(d / "bets.json").write_text(json.dumps(doc2))
doc3 = B.build(d, d / "missing.csv", after)
check("without stats on hand the published stats are kept", doc3["stats"] == doc2["stats"] and "kept" in doc3["notes"][0])

print(f"\n{sum(res)} passed, {len(res) - sum(res)} failed"); sys.exit(0 if all(res) else 1)
