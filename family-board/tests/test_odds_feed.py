"""Sportsbook feed (refresh/odds_feed.py) on SIMULATED OddsPapi responses shaped like its documented v4 API.
Every price here is made up. Run: python3 tests/test_odds_feed.py"""
import json, sys, urllib.parse
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "refresh"))
import odds_feed as OF  # noqa: E402

res = []
def check(n, ok, d=""):
    res.append(bool(ok)); print(("PASS " if ok else "FAIL ") + n + (f" — {d}" if d else ""))

KEY = "sk_test_SECRET123"
games = [{"game_id": "2026_11_BUF_NYJ", "week": 11, "away": "BUF", "home": "NYJ", "kickoff_et": "2026-11-22T13:00"},
         {"game_id": "2026_11_CAR_NO", "week": 11, "away": "CAR", "home": "NO", "kickoff_et": "2026-11-22T13:00"},
         {"game_id": "2026_11_KC_DEN", "week": 11, "away": "KC", "home": "DEN", "kickoff_et": "2026-11-19T20:15"}]
cand = lambda i, n, t: {"gsis_id": i, "full_name": n, "team": t}
slate = {"week": 11, "games": [
    {"game_id": "2026_11_BUF_NYJ", "teams": [{"team": "BUF", "candidates": [cand("00-1", "James Cook", "BUF"), cand("00-2", "Marvin Harrison Jr.", "BUF")]}, {"team": "NYJ", "candidates": [cand("00-3", "Breece Hall", "NYJ")]}]},
    {"game_id": "2026_11_CAR_NO", "teams": [{"team": "CAR", "candidates": [cand("00-4", "Chuba Hubbard", "CAR")]}, {"team": "NO", "candidates": [cand("00-5", "Alvin Kamara", "NO")]}]},
    {"game_id": "2026_11_KC_DEN", "teams": [{"team": "KC", "candidates": [cand("00-6", "Travis Kelce", "KC")]}, {"team": "DEN", "candidates": []}]}]}
FIX = [{"fixtureId": "fxA", "startTime": "2026-11-22T18:00:00.000Z", "participant1Name": "New York Jets", "participant2Name": "Buffalo Bills"},
       {"fixtureId": "fxB", "startTime": "2026-11-22T18:00:00.000Z", "participant1Name": "New Orleans Saints", "participant2Name": "Carolina Panthers"},
       {"fixtureId": "fxC", "startTime": "2026-11-20T01:15:00.000Z", "participant1Name": "Denver Broncos", "participant2Name": "Kansas City Chiefs"},
       {"fixtureId": "fxZ", "startTime": "2026-11-22T18:00:00.000Z", "participant1Name": "Miami Dolphins", "participant2Name": "New York Giants"}]
CAT = [{"marketId": 2001, "marketName": "Handicap (incl. overtime)", "handicap": -3.5, "outcomes": [{"outcomeId": 1, "outcomeName": "1"}, {"outcomeId": 2, "outcomeName": "2"}]},
       {"marketId": 2002, "marketName": "Handicap (incl. overtime)", "handicap": -6.5, "outcomes": [{"outcomeId": 1, "outcomeName": "1"}, {"outcomeId": 2, "outcomeName": "2"}]},
       {"marketId": 2003, "marketName": "Handicap First Half", "handicap": -1.5, "outcomes": [{"outcomeId": 1, "outcomeName": "1"}, {"outcomeId": 2, "outcomeName": "2"}]},
       {"marketId": 3001, "marketName": "Total (incl. overtime)", "handicap": 44.5, "outcomes": [{"outcomeId": 1, "outcomeName": "Over"}, {"outcomeId": 2, "outcomeName": "Under"}]},
       {"marketId": 3002, "marketName": "Total (incl. overtime)", "handicap": 50.5, "outcomes": [{"outcomeId": 1, "outcomeName": "Over"}, {"outcomeId": 2, "outcomeName": "Under"}]},
       {"marketId": 141, "marketName": "Winner (incl. overtime)", "outcomes": [{"outcomeId": 142, "outcomeName": "2"}, {"outcomeId": 141, "outcomeName": "1"}]},
       {"marketId": 143, "marketName": "Regular Time Result", "outcomes": [{"outcomeId": 143, "outcomeName": "1"}, {"outcomeId": 144, "outcomeName": "X"}, {"outcomeId": 145, "outcomeName": "2"}]},
       {"marketId": 14388, "marketName": "Player To Score TD (incl. overtime)", "outcomes": [{"outcomeId": 1, "outcomeName": "Yes"}, {"outcomeId": 2, "outcomeName": "No"}]},
       {"marketId": 144637, "marketName": "Player To Score TD (incl. overtime)", "outcomes": [{"outcomeId": 11, "outcomeName": "1+"}, {"outcomeId": 12, "outcomeName": "2+"}, {"outcomeId": 13, "outcomeName": "3+"}]},
       {"marketId": 500, "marketName": "Player First TD Scorer", "outcomes": [{"outcomeId": 1, "outcomeName": "Yes"}]},
       {"marketId": 600, "marketName": "Player Receiving Yards", "handicap": 29.5, "outcomes": [{"outcomeId": 1, "outcomeName": "Over"}]}]
P = lambda name, dec, active=True: {"playerName": name, "price": dec, "active": active, "changedAt": "2026-11-17T10:00:00Z", "bookmakerChangedAt": "2026-11-17T09:58:00Z"}
def board(scale=1.0):
    return {"bookmakerOdds": {
        "fanduel": {"markets": {"2001": {"outcomes": {"1": {"players": {"0": dict(P("", 1.91), mainLine=True)}}, "2": {"players": {"0": dict(P("", 1.91), mainLine=True)}}}},
                                "2002": {"outcomes": {"1": {"players": {"0": P("", 2.6)}}, "2": {"players": {"0": P("", 1.5)}}}},
                                "2003": {"outcomes": {"1": {"players": {"0": dict(P("", 1.9), mainLine=True)}}, "2": {"players": {"0": dict(P("", 1.9), mainLine=True)}}}},
                                "3001": {"outcomes": {"1": {"players": {"0": dict(P("", 1.87 * scale), mainLine=True)}}, "2": {"players": {"0": dict(P("", 1.95), mainLine=True)}}}},
                                "3002": {"outcomes": {"1": {"players": {"0": P("", 2.9)}}, "2": {"players": {"0": P("", 1.4)}}}},
                                "141": {"marketActive": True, "outcomes": {"141": {"players": {"0": P("", 2.9 * scale)}}, "142": {"players": {"0": P("", 1.43)}}}},
                                "143": {"outcomes": {"143": {"players": {"0": P("", 3.1)}}, "144": {"players": {"0": P("", 15.0)}}, "145": {"players": {"0": P("", 1.5)}}}},
                                "14388": {"outcomes": {"1": {"players": {"0": P("", 1.9), "77": P("Cook, James", 1.8 * scale), "78": P("Harrison Jr., Marvin", 3.0), "79": P("Nobody, Joe", 5.0), "80": P("Hall, Breece", 2.5, active=False)}},
                                                        "2": {"players": {"77": P("Cook, James", 1.9)}}}},
                                "500": {"outcomes": {"1": {"players": {"77": P("Cook, James", 7.0)}}}},
                                "600": {"outcomes": {"1": {"players": {"77": P("Cook, James", 1.87)}}}}}},
        "draftkings": {"markets": {"2002": {"outcomes": {"1": {"players": {"0": P("", 2.6)}}, "2": {"players": {"0": P("", 1.5)}}}},
                                   "2001": {"outcomes": {"1": {"players": {"0": P("", 1.95)}}, "2": {"players": {"0": P("", 1.87)}}}},
                                   "3001": {"outcomes": {"1": {"players": {"0": P("", 1.9)}}, "2": {"players": {"0": P("", 1.9, active=False)}}}},
                                   "141": {"outcomes": {"141": {"players": {"0": P("", 2.85)}}, "142": {"players": {"0": P("", 1.444, active=False)}}}},
                                   "144637": {"outcomes": {"11": {"players": {"77": P("Cook, James", 1.87), "81": P("Hall, Breece", 0)}},
                                                           "12": {"players": {"77": P("Cook, James", 6.5)}},
                                                           "13": {"players": {"77": P("Cook, James", 21.0)}}}}}},
        "pinnacle": {"markets": {"141": {"outcomes": {"141": {"players": {"0": P("", 2.5)}}, "142": {"players": {"0": P("", 1.6)}}}},
                                 "2001": {"outcomes": {"1": {"players": {"0": dict(P("", 1.95), mainLine=True)}}, "2": {"players": {"0": dict(P("", 1.95), mainLine=True)}}}},
                                 "3001": {"outcomes": {"1": {"players": {"0": P("", 2.0)}}, "2": {"players": {"0": P("", 1.87)}}}}}},
        "circasports": {"markets": {"141": {"outcomes": {"141": {"players": {"0": P("", 2.45)}}, "142": {"players": {"0": P("", 1.62)}}}}}},
        "kalshi": {"markets": {"14388": {"outcomes": {"1": {"players": {"77": P("Cook, James", 2.0), "78": P("Harrison Jr., Marvin", 3.4)}}, "2": {"players": {"77": P("Cook, James", 1.9)}}}}}},
        "betfirst.be": {"markets": {"14388": {"outcomes": {"1": {"players": {"77": P("Cook, James", 2.4)}}}}}},
        "caesars": {"suspended": True, "markets": {"14388": {"outcomes": {"1": {"players": {"77": P("Cook, James", 2.2)}}}}}}}}
calls = []
def make_get(odds_by_fx, fail=None, limit_first=False):
    state = {"limited": limit_first}
    def get(url, timeout=60):
        u = urllib.parse.urlparse(url); q = dict(urllib.parse.parse_qsl(u.query)); path = u.path.split("/v4/")[1]; calls.append((path, q))
        assert q.get("apiKey") == KEY
        if state["limited"]:
            state["limited"] = False; return 429, json.dumps({"error": {"retryMs": 10}})
        if fail and path == fail[0] and (len(fail) < 3 or q.get("fixtureId") == fail[2]):
            return fail[1], f'{{"error":"bad","url":"{url}"}}'
        if path == "fixtures": return 200, json.dumps(FIX)
        if path == "markets": return 200, json.dumps(CAT)
        if path == "odds": return 200, json.dumps(odds_by_fx.get(q["fixtureId"], {"bookmakerOdds": {}}))
        return 404, "{}"
    return get
NOW = datetime(2026, 11, 21, 15, 0, tzinfo=timezone.utc)   # Saturday: the Thursday game has been played
slept = []
api = OF.Api(KEY, get=make_get({"fxA": board(), "fxB": {"bookmakerOdds": {}}}, limit_first=True), sleep=slept.append)
doc = OF.pull(api, games, slate, None, NOW)
by = {(r["player"], r["book"], r["market"]): r for r in doc["rows"]}
check("FanDuel and DraftKings anytime prices, converted from decimal to American", by[("James Cook", "FanDuel", "anytime_td")]["american"] == -125 and by[("James Cook", "DraftKings", "anytime_td")]["american"] == -115 and by[("Marvin Harrison Jr.", "FanDuel", "anytime_td")]["american"] == 200,
      str({k: v["american"] for k, v in by.items()}))
check('outcome "2+" becomes the 2+ TDs market; "3+", "No", First TD and yardage markets are ignored', by[("James Cook", "DraftKings", "2plus_td")]["american"] == 550 and len(doc["rows"]) == 4, f"{len(doc['rows'])} rows")
check("other books (and a suspended book) are ignored", {r["book"] for r in doc["rows"]} == {"FanDuel", "DraftKings"})
check("inactive prices, zero prices and the game line (player 0) are skipped", not any(r["player"] == "Breece Hall" for r in doc["rows"]))
check('"Last, First" names with a suffix are matched to the app\'s player id', by[("Marvin Harrison Jr.", "FanDuel", "anytime_td")]["gsis_id"] == "00-2")
check("a name that matches no slate player is reported, not guessed", doc["unmatched"] == ["2026_11_BUF_NYJ: Joe Nobody (FanDuel)"], str(doc["unmatched"]))
check("each row is tied to its game, timed at the pull, and keeps the book's own change time", all(r["game_id"] == "2026_11_BUF_NYJ" and r["captured_at"] == NOW.isoformat(timespec="seconds") and r["changed_at"] == "2026-11-17T09:58:00Z" and r["time_source"] == "sportsbook feed" for r in doc["rows"]))
check("a game that has kicked off is not requested", not any(q.get("fixtureId") == "fxC" for p, q in calls) and doc["coverage"]["games_open"] == 2)
check("a 429 is retried after the wait the API names", any(abs(x - 0.31) < 0.01 for x in slept), str(slept))
check("requests per pull: fixtures + markets + one per open game", doc["requests"] == 5, str(doc["requests"]))   # 1 limited + 4
# game moneylines (FIX[0]: participant 1 = New York Jets = home, participant 2 = Buffalo Bills = away)
ml = {m["book"]: m for m in doc["moneylines"]}
check("moneyline: the feed's outcome 1/2 is mapped to home/away by team name, converted to American", ml["FanDuel"]["home"] == "NYJ" and ml["FanDuel"]["home_american"] == 190 and ml["FanDuel"]["away"] == "BUF" and ml["FanDuel"]["away_american"] == -233 and ml["FanDuel"]["game_id"] == "2026_11_BUF_NYJ", json.dumps(ml["FanDuel"]))
check("moneyline: a book with only one side active is left out; the 3-way regular-time market is ignored", list(ml) == ["FanDuel"] and len(doc["moneylines"]) == 1)
# main spread and total (FIX[0]: participant 1 = New York Jets = home, so the feed's -3.5 handicap is the HOME line)
gl = {m["book"]: m for m in doc["game_lines"]}
check("spread: the book's marked main line, as the home team's line, both prices in American", gl["FanDuel"]["spread"] == {"home_line": -3.5, "home_american": -110, "away_american": -110}, json.dumps(gl["FanDuel"]["spread"]))
check("total: the main line with Over and Under prices", gl["FanDuel"]["total"] == {"line": 44.5, "over_american": -115, "under_american": -105}, json.dumps(gl["FanDuel"]["total"]))
check("no main-line mark: the most even-priced line is used; a market with one side inactive is left out", gl["DraftKings"]["spread"]["home_line"] == -3.5 and gl["DraftKings"]["total"] is None, json.dumps(gl["DraftKings"]))
check("half and quarter lines are ignored", all(m["spread"]["home_line"] != -1.5 for m in doc["game_lines"]))
fx_flip = dict(FIX[0], participant1Name="Buffalo Bills", participant2Name="New York Jets")
flip = {m["book"]: m for m in OF.game_lines(board(), {"handicap": {str(m["marketId"]): m.get("handicap") for m in CAT}, "market": {str(m["marketId"]): m["marketName"] for m in CAT}, "outcome": {(str(m["marketId"]), str(o["outcomeId"])): o["outcomeName"] for m in CAT for o in m["outcomes"]}}, games[0], fx_flip, "t")}
check("when the feed lists the away team first, the line is flipped to the home team's side", flip["FanDuel"]["spread"]["home_line"] == 3.5)
# ---- fair prices and the value tracker
ps = OF.devig([OF.implied(-110), OF.implied(-110)]); check("margin removal: an even two-sided price is 50/50", abs(ps[0] - 0.5) < 1e-6 and abs(sum(ps) - 1) < 1e-6)
lp = OF.devig([OF.implied(600), OF.implied(-900)]); prop = OF.implied(600) / (OF.implied(600) + OF.implied(-900))
check("margin removal: a long shot gets LESS than the simple divide-by-total method gives it", abs(sum(lp) - 1) < 1e-6 and lp[0] < prop, f"power {lp[0]:.4f} vs simple {prop:.4f}")
fd_gl = gl["FanDuel"]; fd_ml = ml["FanDuel"]
check("game lines carry the sharp books' fair chance at the same line", fd_gl["fair"]["spread"] == {"home": 0.5, "away": 0.5, "n": 1} and fd_gl["fair"]["total"]["n"] == 1 and abs(fd_gl["fair"]["total"]["over"] + fd_gl["fair"]["total"]["under"] - 1) < 1e-3, json.dumps(fd_gl["fair"]))
check("the moneyline's fair chance averages the two sharp books (n = 2)", fd_ml["fair"]["n"] == 2 and 0.38 < fd_ml["fair"]["home"] < 0.40 and abs(fd_ml["fair"]["home"] + fd_ml["fair"]["away"] - 1) < 1e-3, json.dumps(fd_ml["fair"]))
check("a touchdown price carries the exchange's fair chance only where both Yes and No are posted", abs(by[("James Cook", "FanDuel", "anytime_td")]["fair_p"] - OF.devig([0.5, 1 / 1.9])[0]) < 1e-3 and "fair_p" not in by[("Marvin Harrison Jr.", "FanDuel", "anytime_td")])
check("the sharp book's own main line is kept for reference", doc["sharp_lines"]["2026_11_BUF_NYJ"]["book"] == "Pinnacle" and doc["sharp_lines"]["2026_11_BUF_NYJ"]["spread"]["home_line"] == -3.5)
log = OF.update_value_log([], doc, games, NOW)
ids = [e["id"] for e in log]
check("only a price that beats fair by 1%+ with two references is logged: the FanDuel home moneyline (+190 vs ~39% fair)", ids == ["11|2026_11_BUF_NYJ|FanDuel|ml|home|"] and log[0]["american"] == 190 and log[0]["refs"] == 2 and log[0]["ev_pct"] > 10, json.dumps(log)[:300])
check("spread, total and touchdown prices that cost money are not logged", not any(x in "".join(ids) for x in ("spread", "total", "anytime_td")))
check("a second pull doesn't log the same flag twice", len(OF.update_value_log(log, doc, games, NOW)) == 1)
# second pull: a price moved; the first price is kept as the opening price
later = datetime(2026, 11, 21, 16, 0, tzinfo=timezone.utc)
doc2 = OF.pull(OF.Api(KEY, get=make_get({"fxA": board(scale=1.1), "fxB": {"bookmakerOdds": {}}})), games, slate, doc, later)
r = next(x for x in doc2["rows"] if (x["player"], x["book"], x["market"]) == ("James Cook", "FanDuel", "anytime_td"))
check("a moved price keeps the first price as the opening price (line moves)", r["american"] == -102 and r["open_american"] == -125 and r["open_captured_at"] == doc["rows"][0]["captured_at"], json.dumps({k: r.get(k) for k in ("american", "open_american", "open_captured_at")}))
m2 = doc2["moneylines"][0]
check("moneyline: a move keeps the opening prices", m2["home_american"] == 219 and m2["open_home_american"] == 190 and m2["open_away_american"] == -233, json.dumps({k: m2[k] for k in m2 if "american" in k}))
g2 = {m["book"]: m for m in doc2["game_lines"]}["FanDuel"]
check("a moved total keeps the opening line and prices", g2["total"]["over_american"] == 106 and g2["open_total"]["over_american"] == -115 and g2["open_spread"]["home_line"] == -3.5, json.dumps({"total": g2["total"], "open_total": g2["open_total"]}))
check("line history: one entry at the first pull, a second only when something moved", len(gl["FanDuel"]["history"]) == 1 and len(g2["history"]) == 2 and g2["history"][0]["total"] == 44.5 and g2["history"][-1]["ml_home"] == 219, json.dumps(g2["history"]))
doc2b = OF.pull(OF.Api(KEY, get=make_get({"fxA": board(scale=1.1), "fxB": {"bookmakerOdds": {}}})), games, slate, doc2, later)
check("an unchanged pull adds nothing to the history", len({m["book"]: m for m in doc2b["game_lines"]}["FanDuel"]["history"]) == 2)
log2 = OF.update_value_log(json.loads(json.dumps(log)), doc2, games, later)
check("the flag is followed to the close: closing fair chance and closing line value are recorded", log2[0]["close_fair_p"] == log[0]["fair_p"] and log2[0]["clv_pts"] == round((log[0]["fair_p"] - OF.implied(190)) * 100, 2) and log2[0]["american"] == 190, json.dumps({k: log2[0].get(k) for k in ("close_fair_p", "clv_pts", "close_at")}))
fin = [dict(g, status="final", away_score=17, home_score=20) if g["game_id"] == "2026_11_BUF_NYJ" else g for g in games]
log3 = OF.update_value_log(json.loads(json.dumps(log2)), {}, fin, later)
check("after the final (NYJ 20, BUF 17) the home moneyline flag is a win paying 1.9 units", log3[0]["result"] == "win" and log3[0]["units"] == 1.9 and log3[0]["final"] == "BUF 17, NYJ 20", json.dumps({k: log3[0].get(k) for k in ("result", "units", "final")}))
e = lambda m, s, l: {"market": m, "side": s, "line": l, "game_id": "g"}
G = {"status": "final", "home_score": 24, "away_score": 21}
check("grading: spread, total and push cases", [OF._grade(e("spread", "home", -3), G, None), OF._grade(e("spread", "home", -3.5), G, None), OF._grade(e("spread", "away", 3.5), G, None), OF._grade(e("total", "over", 45), G, None), OF._grade(e("total", "under", 45.5), G, None), OF._grade(e("ml", "away", None), G, None)] == ["push", "loss", "win", "push", "win", "loss"])
check("a touchdown flag waits for the touchdown records, then grades on the scorer", OF._grade({**e("anytime_td", "yes", None), "gsis_id": "00-1"}, G, None) is None and OF._grade({**e("anytime_td", "yes", None), "gsis_id": "00-1"}, G, {("g", "00-1")}) == "win" and OF._grade({**e("anytime_td", "yes", None), "gsis_id": "00-9"}, G, {("g", "00-1")}) == "loss")
# a price the book took down disappears; a game that could not be pulled keeps its last prices
b3 = board(); del b3["bookmakerOdds"]["draftkings"]
doc3 = OF.pull(OF.Api(KEY, get=make_get({"fxA": b3})), games, slate, doc2, later)
check("a price the book removed is no longer shown", not any(x["book"] == "DraftKings" for x in doc3["rows"]) and "DraftKings" in doc3.get("note", ""), doc3.get("note", ""))
doc4 = OF.pull(OF.Api(KEY, get=make_get({"fxB": {"bookmakerOdds": {}}}, fail=("odds", 500, "fxA"))), games, slate, doc2, later)
check("one game's failed request keeps that game's last prices and is reported", len(doc4["rows"]) == 4 and doc4["coverage"]["failed"] and "2026_11_BUF_NYJ" in doc4["coverage"]["failed"][0], str(doc4["coverage"]["failed"])[:120])
# after kickoff nothing is requested and the last pregame prices stay
calls.clear(); after = datetime(2026, 11, 22, 19, 0, tzinfo=timezone.utc)
doc5 = OF.pull(OF.Api(KEY, get=make_get({})), games, slate, doc2, after)
check("after the last kickoff no request is made and the pregame prices and moneylines are kept", calls == [] and len(doc5["rows"]) == 4 and len(doc5["moneylines"]) == 1)
check("a new week starts clean (last week's prices are not carried over)", OF.pull(OF.Api(KEY, get=make_get({})), games, {**slate, "week": 12, "games": []}, doc2, after)["rows"] == [])
# hasOdds: a game with no board yet costs no request, and its earlier prices (if any) are kept
calls.clear(); FIX[0]["hasOdds"] = False; FIX[1]["hasOdds"] = True
doc6 = OF.pull(OF.Api(KEY, get=make_get({"fxA": board(), "fxB": {"bookmakerOdds": {}}})), games, slate, doc2, later)
check("a game the feed marks hasOdds=false is not requested; its earlier prices stay", not any(q.get("fixtureId") == "fxA" for p, q in calls) and doc6["coverage"]["no_board"] == ["2026_11_BUF_NYJ"] and len(doc6["rows"]) == 4 and doc6["requests"] == 3, f"requests={doc6['requests']}")
FIX[1]["hasOdds"] = False
doc7 = OF.pull(OF.Api(KEY, get=make_get({})), games, slate, None, later)
check("no boards posted yet: two requests, a plain note, not an error", doc7["requests"] == 2 and doc7["ok"] and "haven't posted" in doc7["note"] and doc7["rows"] == [], doc7.get("note"))
del FIX[0]["hasOdds"]; del FIX[1]["hasOdds"]
# the key never reaches an error message, a file or the output
try:
    OF.Api(KEY, get=make_get({}, fail=("fixtures", 500))).call("fixtures", sportId=14); msg = ""
except OF.FeedError as e:
    msg = str(e)
check("an error message never contains the key", msg and KEY not in msg and "apiKey=***" in msg, msg[:120])
try:
    OF.Api(KEY, get=make_get({}, fail=("fixtures", 401))).call("fixtures"); msg = ""
except OF.FeedError as e:
    msg = str(e)
check("a refused key gives a clear message", "refused" in msg and KEY not in msg, msg)
import tempfile, os, io, contextlib
tmp = Path(tempfile.mkdtemp()); OF.OUT = tmp
(tmp / "games.json").write_text(json.dumps(games)); (tmp / "slate.json").write_text(json.dumps(slate)); OF.write(doc2)
kf = tmp / "key.json"; kf.write_text(json.dumps({"id": "oddspapi", "data": {"key": KEY, "saved_at": "x"}})); os.environ["ODDSPAPI_KEY_FILE"] = str(kf)
check("the key is read from the document the admin page saves", OF.read_key() == KEY)
# main() uses the real clock; pin the pull to the test's Saturday so these checks do not depend on today's date
_real_pull = OF.pull; OF.pull = lambda api, games, slate, prev, now=None: _real_pull(api, games, slate, prev, NOW)
real = OF.http_get; OF.http_get = make_get({}, fail=("fixtures", 500)); OF.Api.__init__.__defaults__ = (OF.http_get, OF.time.sleep)
buf = io.StringIO()
with contextlib.redirect_stdout(buf):
    rc = OF.main(["pull", "--force"])   # a manual pull always runs; the scheduled one only near a kickoff slot
saved = json.loads((tmp / "odds_feed.json").read_text())
check("a failed pull keeps the previous prices, records the error and does not fail the refresh", rc == 0 and len(saved["rows"]) == 4 and saved["ok"] is False and saved["error"], saved.get("error", "")[:80])
check("the key is in neither the saved file nor the printed output", KEY not in (tmp / "odds_feed.json").read_text() and KEY not in buf.getvalue())
del os.environ["ODDSPAPI_KEY_FILE"]; buf = io.StringIO()
with contextlib.redirect_stdout(buf):
    rc = OF.main(["pull", "--force"])   # a manual pull always runs; the scheduled one only near a kickoff slot
check("no key: nothing is pulled, nothing is changed, the refresh carries on", rc == 0 and "no key" in buf.getvalue() and json.loads((tmp / "odds_feed.json").read_text()) == saved)
OF.archive({**doc2, "week": 10}, 11); OF.archive({**doc2, "week": 10}, 11); OF.archive({**doc2, "week": 11}, 11)
hist = json.loads((tmp / "odds_feed_history.json").read_text())["rows"]
check("when the week moves on, last week's final prices are archived once for grading", len(hist) == 4 and all(r["week"] == 10 for r in hist))
check("the week's last game lines are archived too, once, with the moneyline", len(json.loads((tmp / "odds_feed_history.json").read_text())["games"]) == len(doc2["game_lines"]) and json.loads((tmp / "odds_feed_history.json").read_text())["games"][0]["week"] == 10, str(len(json.loads((tmp / "odds_feed_history.json").read_text())["games"])))
# pull schedule: one pull per kickoff slot, about an hour before it (kickoffs within 45 minutes share a slot)
from datetime import datetime as _dt
_g = [{"game_id": "a", "week": 11, "kickoff_et": "2026-11-22T13:00"}, {"game_id": "b", "week": 11, "kickoff_et": "2026-11-22T13:00"},
      {"game_id": "c", "week": 11, "kickoff_et": "2026-11-22T16:05"}, {"game_id": "d", "week": 11, "kickoff_et": "2026-11-22T16:25"},
      {"game_id": "e", "week": 11, "kickoff_et": "2026-11-22T20:20"}, {"game_id": "x", "week": 12, "kickoff_et": "2026-11-26T12:30"}]
_now = _dt.fromisoformat("2026-11-22T12:05").replace(tzinfo=OF.ET)
_slots = OF.kickoff_slots(_g, {"week": 11}, None, _now)
check("kickoff slots: 1:00, 4:05 (with 4:25) and 8:20 are three slots; another week's games are ignored", [x[0] for x in _slots] == ["2026-11-22T13:00", "2026-11-22T16:05", "2026-11-22T20:20"], str(_slots))
check("the run about an hour before the first kickoff is the one that pulls", OF.due_slot(_slots, {})[0] == "2026-11-22T13:00")
check("a slot already pulled is not pulled again, and the next slot is not due yet", OF.due_slot(_slots, {"2026-11-22T13:00": {"attempts": 1, "ok": True}}) is None)
check("a failed slot gets one retry and then no more", OF.due_slot(_slots, {"2026-11-22T13:00": {"attempts": 1, "ok": False}})[0] == "2026-11-22T13:00" and OF.due_slot(_slots, {"2026-11-22T13:00": {"attempts": 2, "ok": False}}) is None)
# a flexed game: the feed's kickoff is 3 h 25 min from the schedule's, still matched, and its time is recorded
flexed = dict(FIX[0], startTime="2026-11-22T21:25:00.000Z")
check("a flexed game (kickoff moved by hours) is still matched to its fixture", OF.match_fixture(flexed, games)["game_id"] == "2026_11_BUF_NYJ")
check("the feed's kickoff time is recorded per game, in Eastern time", doc["kickoffs"].get("2026_11_BUF_NYJ") == "2026-11-22T13:00" and doc5["kickoffs"] == doc2["kickoffs"], str(doc["kickoffs"]))
check("two teams sharing a city are told apart (Jets/Giants, Rams/Chargers)", OF.match_fixture(FIX[3], games) is None and OF.match_fixture(FIX[0], games)["game_id"] == "2026_11_BUF_NYJ")
# ---- player-prop line archive (research): main Over/Under lines at FanDuel and DraftKings, with the sharp fair chance
PCAT = {"market": {"9001": "Over Under Player Receiving Yards (incl. overtime)", "9002": "Over Under Player Receiving Yards (incl. overtime)",
                   "9003": "Over Under Player Receiving Yards (incl. overtime)", "9010": "Over Under Player Receiving Yards First Half", "9020": "Over Under Player Rush Attempts (incl. overtime)"},
        "handicap": {"9001": 49.5, "9002": 59.5, "9003": 52.5, "9010": 24.5, "9020": 14.5},
        "outcome": {(mid, o): n for mid in ("9001", "9002", "9003", "9010", "9020") for o, n in (("1", "Over"), ("2", "Under"))}}
def _ou(over, under=None, name="Cook, James", pid="77"):
    d = {"1": {"players": {pid: P(name, over)}}}
    if under:
        d["2"] = {"players": {pid: P(name, under)}}
    return {"outcomes": d}
pboard = {"bookmakerOdds": {
    "fanduel": {"markets": {"9001": _ou(1.87, 1.95), "9002": _ou(2.6), "9010": _ou(1.9, 1.9), "9020": _ou(1.8, 2.0, "Nobody, Joe", "79")}},
    "draftkings": {"markets": {"9001": _ou(1.5, 2.6), "9003": _ou(1.91, 1.91)}},
    "pinnacle": {"markets": {"9001": _ou(1.9, 2.0), "9003": _ou(2.05, 1.85)}},
    "novig.us": {"markets": {"9001": _ou(1.95, 1.95)}},
    "betfirst.be": {"markets": {"9001": _ou(3.0, 1.3)}}}}
pl_rows = OF.prop_lines(pboard, PCAT, games[0], OF.Players(slate["games"][0]), "2026-11-22T17:00:00+00:00")
pl = {(r["p"], r["s"], r["b"]): r for r in pl_rows}
fd = pl[("James Cook", "rec_yds", "FD")]; dk = pl[("James Cook", "rec_yds", "DK")]
check("prop archive: a book's main line is the number it prices on both sides (one-sided alternates and half-game props are dropped)",
      fd["l"] == 49.5 and fd["o"] == -115 and fd["u"] == -105 and len(pl_rows) == 3, json.dumps(fd))
check("prop archive: with several two-sided numbers, the most even one is the main line", dk["l"] == 52.5 and dk["o"] == -110 and dk["u"] == -110, json.dumps(dk))
check("prop archive: the fair chance is the mean of the sharp references that price that same number on both sides (other books ignored)",
      fd["fn"] == 2 and abs(fd["f"] - (OF.devig([1 / 1.9, 1 / 2.0])[0] + 0.5) / 2) < 1e-3 and dk["fn"] == 1, f"{fd['f']} from {fd['fn']}; DK {dk['f']} from {dk['fn']}")
check("prop archive: the sharpest book's own main line is kept beside it", fd["rb"] == "Pinnacle" and fd["rl"] == 49.5 and dk["rl"] == 49.5 and 0.5 < fd["rf"] < 0.53, f"{fd['rb']} {fd['rl']} {fd['rf']}")
check("prop archive: a matched player gets the app's id; an unmatched one is still saved by the feed's name and id",
      fd["id"] == "00-1" and fd["fid"] == "77" and pl[("Joe Nobody", "rush_att", "FD")]["id"] is None and pl[("Joe Nobody", "rush_att", "FD")]["f"] is None)
import tempfile as _tf
_keep = OF.OUT; OF.OUT = Path(_tf.mkdtemp()); (OF.OUT / "odds_feed_history.json").write_text(json.dumps({"rows": [{"week": 10}], "games": [{"week": 10}]}))
OF.save_prop_lines(pl_rows, 11)
later = [dict(r, l=51.5, o=-120, u=100, at="2026-11-22T17:30:00+00:00") if (r["b"], r["s"]) == ("FD", "rec_yds") else dict(r, at="2026-11-22T17:30:00+00:00") for r in pl_rows]
OF.save_prop_lines(later, 11); OF.save_prop_lines([dict(pl_rows[0], g="2026_12_BUF_MIA")], 12)
_h = json.loads((OF.OUT / "odds_feed_history.json").read_text()); _p = {(r["w"], r["p"], r["s"], r["b"]): r for r in _h["props"]}; _r = _p[(11, "James Cook", "rec_yds", "FD")]
check("prop archive: saved in the history file beside the other history, one row per week, game, player, stat and book",
      len(_h["props"]) == 4 and _h["rows"] == [{"week": 10}] and _h["games"] == [{"week": 10}], str(len(_h["props"])))
check("prop archive: the first pull is kept as the open, the last pull before kickoff is the close",
      (_r["l0"], _r["o0"], _r["u0"], _r["at0"]) == (49.5, -115, -105, "2026-11-22T17:00:00+00:00") and (_r["l"], _r["o"], _r["u"], _r["at"]) == (51.5, -120, 100, "2026-11-22T17:30:00+00:00"), json.dumps(_r))
# end to end through main(): the same pull that saves the touchdown prices saves the prop lines, in the history file only
CAT.append({"marketId": 9001, "marketName": "Over Under Player Receiving Yards (incl. overtime)", "handicap": 49.5, "outcomes": [{"outcomeId": 1, "outcomeName": "Over"}, {"outcomeId": 2, "outcomeName": "Under"}]})
_b = board(); _b["bookmakerOdds"]["fanduel"]["markets"]["9001"] = _ou(1.87, 1.95); _b["bookmakerOdds"]["pinnacle"]["markets"]["9001"] = _ou(1.9, 2.0)
OF.OUT = Path(_tf.mkdtemp()); (OF.OUT / "games.json").write_text(json.dumps(games)); (OF.OUT / "slate.json").write_text(json.dumps(slate))
os.environ["ODDSPAPI_KEY_FILE"] = str(kf); OF.http_get = make_get({"fxA": _b}); OF.Api.__init__.__defaults__ = (OF.http_get, lambda s: None)
buf = io.StringIO()
with contextlib.redirect_stdout(buf):
    rc = OF.main(["pull", "--force"])
_s2 = json.loads((OF.OUT / "odds_feed.json").read_text()); _h2 = json.loads((OF.OUT / "odds_feed_history.json").read_text())
check("prop archive: a pull saves the main prop lines in the history file, counts them, uses no extra request and keeps them out of the app's price file",
      rc == 0 and _s2["ok"] and _s2["coverage"]["prop_lines"] == 1 and _s2["requests"] == 4 and "_prop_lines" not in _s2 and "props" not in _s2 and len(_h2["props"]) == 1
      and _h2["props"][0]["w"] == 11 and _h2["props"][0]["id"] == "00-1" and len(_s2["rows"]) == 4 and KEY not in json.dumps(_h2), buf.getvalue()[:200])
del os.environ["ODDSPAPI_KEY_FILE"]; CAT.pop(); OF.OUT = _keep
print(f"\n{sum(res)} passed, {len(res) - sum(res)} failed"); sys.exit(0 if all(res) else 1)
