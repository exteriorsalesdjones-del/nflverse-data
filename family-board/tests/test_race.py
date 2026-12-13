"""Game tags (refresh/race.py): division games, playoff seeding with the NFL tiebreakers, and the must-win rule.

  python3 -m unittest tests.test_race

Fixtures (tests/fixtures/race/) are cut from the public nflverse schedule file: every 2026 game with the file's own
division flag, and regular seasons 2021-2025 with final scores, closing spreads and each season's real playoff field.
"""
import copy
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "refresh"))
import race as R  # noqa: E402

FX = ROOT / "tests" / "fixtures" / "race"
SEASONS = json.loads((FX / "seasons_2021_2025.json").read_text())["seasons"]
DIV26 = json.loads((FX / "div_games_2026.json").read_text())["games"]


def season(year, before_week=None, spread_week=None):
    """A season with only the games before a week final (all of them when no week is given)."""
    rows = [dict(id=g[0], week=g[1], away=g[2], home=g[3], away_score=g[4], home_score=g[5],
                 spread=g[6] if spread_week == g[1] else None, final=before_week is None or g[1] < before_week)
            for g in SEASONS[str(year)]["games"]]
    return R.Season(rows, year)


def games_json(year, final_ids):
    """Rows shaped like games.json, with the named games final and the rest upcoming."""
    return [{"game_id": g[0], "week": g[1], "away": g[2], "home": g[3], "kickoff_et": g[7],
             "status": "final" if g[0] in final_ids else "upcoming",
             "away_score": g[4] if g[0] in final_ids else None, "home_score": g[5] if g[0] in final_ids else None,
             "spread_line": g[6], "total_line": None} for g in SEASONS[str(year)]["games"]]


def mini(results, extra=()):
    """A small made-up season. results: [(away, home, away_score, home_score)]."""
    rows = [dict(id=f"g{i}", week=1 + i // 8, away=a, home=h, away_score=x, home_score=y, spread=None, final=True)
            for i, (a, h, x, y) in enumerate(list(results) + list(extra))]
    return R.Season(rows, 2026)


class Divisions(unittest.TestCase):
    def test_every_2026_game_matches_the_schedule_files_flag(self):
        self.assertEqual(len(DIV26), 272)
        for away, home, flag in DIV26:
            self.assertEqual(R.division_of(away, home) is not None, bool(flag), f"{away} at {home}")
        self.assertEqual(sum(1 for a, h, f in DIV26 if R.division_of(a, h)), 96)        # 32 teams x 6 division games / 2

    def test_five_past_seasons_match_too(self):
        for y, s in SEASONS.items():
            for g in s["games"]:
                self.assertEqual(R.division_of(g[2], g[3]) is not None, bool(g[8]), g[0])

    def test_names(self):
        self.assertEqual(R.division_of("NE", "MIA"), "AFC East")
        self.assertEqual(R.division_of("MIA", "NE"), "AFC East")
        self.assertEqual(R.division_of("LA", "SF"), "NFC West")
        self.assertEqual(R.division_of("LAR", "SF"), "NFC West")            # a sportsbook's code for the Rams
        self.assertEqual(R.division_of("OAK", "SD"), "AFC West")            # the clubs' older codes
        self.assertIsNone(R.division_of("NE", "SEA"))
        self.assertIsNone(R.division_of("NE", "NYG"))
        self.assertIsNone(R.division_of("", "NE"))
        self.assertEqual(sorted(len(v) for v in R.DIVISIONS.values()), [4] * 8)
        self.assertEqual(len(R.DIV_OF), 32)


class Seeding(unittest.TestCase):
    def test_real_playoff_fields_2021_to_2025(self):
        """Field, byes and every wild-card round game (home and away) as they really were."""
        for y, s in SEASONS.items():
            seeds = R.seed_season(season(int(y)))
            self.assertEqual(sorted(t for v in seeds.values() for t in v), s["playoff_teams"], y)
            self.assertEqual(sorted(v[0] for v in seeds.values()), s["byes"], y)
            games = sorted([v[a], v[b]] for v in seeds.values() for a, b in ((1, 6), (2, 5), (3, 4)))
            self.assertEqual(games, s["wild_card_games"], y)

    def test_six_teams_before_2020(self):
        self.assertEqual(R.playoff_spots(2019), 6)
        self.assertEqual(R.playoff_spots(2020), 7)
        self.assertEqual(R.playoff_spots(2026), 7)
        seeds = R.seed_season(season(2025), spots=6)
        self.assertEqual([len(v) for v in seeds.values()], [6, 6])

    def test_division_tie_goes_to_the_head_to_head_winner(self):
        # BUF and MIA both finish 4-2. BUF beat MIA twice, so BUF wins the division; swap those two games (and one
        # each elsewhere so the records stay level) and MIA does.
        base = [("NE", "BUF", 20, 10), ("BUF", "NE", 20, 10), ("NYJ", "BUF", 20, 10), ("BUF", "NYJ", 20, 10),
                ("NE", "MIA", 10, 20), ("MIA", "NE", 20, 10), ("NYJ", "MIA", 10, 20), ("MIA", "NYJ", 20, 10), ("NE", "NYJ", 10, 20), ("NYJ", "NE", 10, 20)]
        a = mini(base + [("MIA", "BUF", 10, 20), ("BUF", "MIA", 20, 10)])
        t = next(R.tables(a, a.res))
        self.assertEqual(t.pct[a.ix["BUF"]], t.pct[a.ix["MIA"]])
        self.assertEqual(R.seed_season(a, spots=1)["AFC"], ["BUF"])
        b = mini([("NE", "BUF", 10, 20), ("BUF", "NE", 20, 10), ("NYJ", "BUF", 10, 20), ("BUF", "NYJ", 20, 10),
                  ("NE", "MIA", 10, 20), ("MIA", "NE", 10, 20), ("NYJ", "MIA", 10, 20), ("MIA", "NYJ", 10, 20), ("NE", "NYJ", 10, 20), ("NYJ", "NE", 10, 20),
                  ("MIA", "BUF", 20, 10), ("BUF", "MIA", 10, 20)])
        t = next(R.tables(b, b.res))
        self.assertEqual(t.pct[b.ix["BUF"]], t.pct[b.ix["MIA"]])
        self.assertEqual(R.seed_season(b, spots=1)["AFC"], ["MIA"])

    def test_wild_card_head_to_head_and_sweep(self):
        # one club from each of three AFC divisions, all 1-1 against the field; outside those games every club is level
        S = mini([("BAL", "BUF", 10, 20), ("BUF", "HOU", 20, 10), ("HOU", "BAL", 10, 20)])      # BUF beat both
        t = next(R.tables(S, S.res))
        ix = S.ix
        self.assertEqual(t.sweep([ix["BUF"], ix["BAL"], ix["HOU"]]), [ix["BUF"]])               # beat each of the others
        self.assertEqual(sorted(t.sweep([ix["BAL"], ix["HOU"]] + [ix["BUF"]])), [ix["BUF"]])
        S2 = mini([("BAL", "BUF", 10, 20), ("HOU", "BUF", 20, 10), ("HOU", "BAL", 10, 20)])     # HOU beat BUF, lost to BAL: no sweep
        t2 = next(R.tables(S2, S2.res))
        self.assertEqual(len(t2.sweep([S2.ix["BUF"], S2.ix["BAL"], S2.ix["HOU"]])), 3)
        S3 = mini([("HOU", "BUF", 10, 20), ("HOU", "BAL", 10, 20), ("BAL", "BUF", 10, 20), ("BUF", "BAL", 10, 20)])
        t3 = next(R.tables(S3, S3.res))                                # HOU lost to each of the others; BUF and BAL split
        self.assertEqual(sorted(t3.sweep([S3.ix["BUF"], S3.ix["BAL"], S3.ix["HOU"]])), sorted([S3.ix["BUF"], S3.ix["BAL"]]))
        # two clubs level on record: the one that won their game is ahead
        two = mini([("BAL", "BUF", 20, 10), ("BUF", "DEN", 20, 10), ("DEN", "BAL", 20, 10)])
        tt = next(R.tables(two, two.res))
        self.assertEqual(tt.wild_top([two.ix["BUF"], two.ix["BAL"]]), two.ix["BAL"])

    def test_a_tie_counts_as_half_a_win(self):
        S = mini([("NE", "BUF", 20, 20), ("MIA", "NYJ", 10, 20)])
        t = next(R.tables(S, S.res))
        self.assertEqual(t.w[S.ix["BUF"]], 0.5)
        self.assertEqual(t.w[S.ix["NE"]], 0.5)
        self.assertEqual(t.w[S.ix["NYJ"]], 1.0)

    def test_seed_season_needs_finished_games(self):
        with self.assertRaises(ValueError):
            R.seed_season(season(2025, before_week=18))


class Race(unittest.TestCase):
    def test_a_finished_season_gives_the_real_field(self):
        S = season(2025)
        out = R.race(S, n=20, seed=1)
        self.assertEqual(sorted(t for t, v in out.items() if v["p"] == 1.0), SEASONS["2025"]["playoff_teams"])
        self.assertTrue(all(v["p"] in (0.0, 1.0) and "p_win" not in v for v in out.values()))

    def test_same_inputs_same_answer(self):
        a = R.race(season(2025, 15, 15), n=600, seed=3)
        b = R.race(season(2025, 15, 15), n=600, seed=3)
        self.assertEqual(a, b)
        self.assertNotEqual(a, R.race(season(2025, 15, 15), n=600, seed=4))

    def test_win_and_loss_halves_add_up(self):
        out = R.race(season(2024, 14, 14), n=1500, seed=9)
        n_teams = 0
        for t, v in out.items():
            if v.get("p_win") is None:
                continue
            n_teams += 1
            self.assertEqual(v["n_win"] + v["n_loss"], 1500)
            self.assertAlmostEqual(v["p"], (v["n_win"] * v["p_win"] + v["n_loss"] * v["p_loss"]) / 1500, places=9)
            self.assertGreaterEqual(v["p_win"] + 0.03, v["p_loss"], t)        # winning never hurts (0.03: run-to-run noise)
        self.assertGreaterEqual(n_teams, 26)                                  # every team with a Week 14 game

    def test_the_spread_sets_this_weeks_chance(self):
        # 2025 Week 15: with the week's closing spreads, favorites win about as often as the spread says
        S = season(2025, 15, 15)
        res = S.play(4000, seed=2)
        for k, g in enumerate(S.games):
            if g["week"] == 15 and g["spread"] is not None:
                self.assertAlmostEqual(float(res[:, k].mean()), R.win_chance(g["spread"]), delta=0.03, msg=g["id"])
        self.assertAlmostEqual(R.win_chance(0), 0.5, places=6)
        self.assertGreater(R.win_chance(7), 0.69)
        self.assertLess(R.win_chance(-7), 0.31)

    def test_final_games_keep_their_results(self):
        S = season(2025, 12)
        res = S.play(50, seed=1)
        for k, g in enumerate(S.games):
            if g["final"]:
                want = 1.0 if g["home_score"] > g["away_score"] else 0.0 if g["home_score"] < g["away_score"] else 0.5
                self.assertTrue((res[:, k] == want).all(), g["id"])

    def test_win_and_in_games_of_real_final_weeks(self):
        # 2021 Week 18: the Chargers were in with a win and out with a loss. 2025 Week 18: Baltimore at Pittsburgh
        # decided the AFC North, and the loser was out.
        out = R.race(season(2021, 18, 18), n=2000, seed=5)
        self.assertTrue(R.is_must_win(out["LAC"]))
        self.assertEqual((out["LAC"]["p_win"], out["LAC"]["p_loss"]), (1.0, 0.0))
        out = R.race(season(2025, 18, 18), n=2000, seed=5)
        for t in ("BAL", "PIT"):
            self.assertTrue(R.is_must_win(out[t]), t)
            self.assertEqual((out[t]["p_win"], out[t]["p_loss"]), (1.0, 0.0))
        # a team already in, or already out, is not tagged
        for t, v in out.items():
            if v["p"] in (0.0, 1.0):
                self.assertFalse(R.is_must_win(v), t)

    def test_the_rule(self):
        self.assertEqual((R.MUST_LOSS_BELOW, R.MUST_WIN_AT_LEAST), (0.05, 0.10))
        self.assertTrue(R.is_must_win({"p_win": 0.10, "p_loss": 0.049}))
        self.assertFalse(R.is_must_win({"p_win": 0.099, "p_loss": 0.0}))      # too little to play for
        self.assertFalse(R.is_must_win({"p_win": 0.9, "p_loss": 0.05}))       # still alive with a loss
        self.assertFalse(R.is_must_win({"p": 0.4}))                           # no game this week
        self.assertFalse(R.is_must_win({"p_win": None, "p_loss": None}))


class Annotate(unittest.TestCase):
    def setUp(self):
        g = SEASONS["2025"]["games"]
        self.week18 = [x for x in g if x[1] == 18]
        self.before = {x[0] for x in g if x[1] < 18}

    def slate(self, games_out):
        return {"week": 18, "games": [copy.deepcopy(x) for x in games_out if x["week"] == 18]}

    def test_tags_on_every_game(self):
        go = games_json(2025, self.before)
        sl = self.slate(go)
        info = R.annotate(sl, go, 2025, n=1500, seed=5)
        self.assertTrue(all("division" in x for x in go))
        self.assertEqual(sum(1 for x in go if x["division"]), 96)
        self.assertEqual(info["division_games"], sum(1 for x in sl["games"] if x["division"]))
        self.assertEqual(len(sl["games"]), 16)
        self.assertTrue(all(isinstance(x["must_win"], list) for x in sl["games"]))
        tagged = sorted(m["team"] for x in sl["games"] for m in x["must_win"])
        self.assertEqual(tagged, sorted(info["must_win"]))
        self.assertIn("BAL", tagged); self.assertIn("PIT", tagged)
        bp = next(x for x in sl["games"] if {x["away"], x["home"]} == {"BAL", "PIT"})
        self.assertEqual(bp["division"], "AFC North")
        self.assertEqual(sorted(m["team"] for m in bp["must_win"]), ["BAL", "PIT"])
        for m in bp["must_win"]:
            self.assertEqual(set(m), {"team", "p_win", "p_loss"})
        r = sl["race"]
        self.assertEqual((r["sims"], r["spots"]), (1500, 7))
        self.assertEqual(r["rule"], {"loss_below": R.MUST_LOSS_BELOW, "win_at_least": R.MUST_WIN_AT_LEAST, "first_week": R.FIRST_WEEK})
        self.assertEqual(r["slots"], len({x[7] for x in self.week18}))
        self.assertEqual(len(r["teams"]), 32)
        json.dumps(sl["race"]); json.dumps(go)                                # plain data, ready to write

    def test_a_tag_does_not_change_once_the_game_has_started(self):
        """A game's tags come from results known before its kickoff and the spreads of its own kickoff slot. Take the
        first slot of Week 18: its numbers are the same before it starts, after it ends, after the whole week ends,
        and after the lines of every later game have moved."""
        first = min(x[7] for x in self.week18)
        early = [x for x in self.week18 if x[7] == first]
        teams = [t for x in early for t in (x[2], x[3])]

        def run(final_ids, move_later_lines=False):
            go = games_json(2025, final_ids)
            if move_later_lines:
                for x in go:
                    if x["week"] == 18 and x["kickoff_et"] != first and x["spread_line"] is not None:
                        x["spread_line"] += 6.5
            sl = self.slate(go); R.annotate(sl, go, 2025, n=1500, seed=5)
            return ({t: sl["race"]["teams"][t] for t in teams}, {x["game_id"]: x["must_win"] for x in sl["games"] if x["kickoff_et"] == first})

        before = run(self.before)
        self.assertEqual(before, run(self.before | {x[0] for x in early}))
        self.assertEqual(before, run(self.before | {x[0] for x in self.week18}))
        self.assertEqual(before, run(self.before, move_later_lines=True))
        # and its own line does count while the game is still to come
        go = games_json(2025, self.before)
        for x in go:
            if x["kickoff_et"] == first and x["week"] == 18:
                x["spread_line"] = 20.0 if x["spread_line"] is None or x["spread_line"] <= 0 else -20.0
        sl = self.slate(go); R.annotate(sl, go, 2025, n=1500, seed=5)
        self.assertNotEqual(before[0], {t: sl["race"]["teams"][t] for t in teams})

    def test_no_must_win_tags_early_in_the_season(self):
        g5 = [x for x in SEASONS["2025"]["games"] if x[1] == 5]
        go = games_json(2025, {x[0] for x in SEASONS["2025"]["games"] if x[1] < 5})
        sl = {"week": 5, "games": [copy.deepcopy(x) for x in go if x["week"] == 5]}
        info = R.annotate(sl, go, 2025, n=200)
        self.assertEqual(info["must_win"], [])
        self.assertNotIn("race", sl)
        self.assertEqual(len(sl["games"]), len(g5))
        self.assertTrue(all(x["must_win"] == [] and "division" in x for x in sl["games"]))
        self.assertEqual(R.FIRST_WEEK, 8)

    def test_an_earlier_result_counts_for_a_later_kickoff(self):
        """A game that ended before a later kickoff is known for the later game and not for games at the same time."""
        times = sorted({x[7] for x in self.week18})
        self.assertGreater(len(times), 1)
        first = [x for x in self.week18 if x[7] == times[0]]
        go = games_json(2025, self.before | {x[0] for x in first})
        sl = self.slate(go)
        R.annotate(sl, go, 2025, n=800, seed=5)
        teams = sl["race"]["teams"]
        for x in first:           # already final, and still given the chances it had before kickoff
            for t in (x[2], x[3]):
                self.assertIn("p_win", teams[t], t)
                self.assertGreater(teams[t]["n_win"], 0); self.assertGreater(teams[t]["n_loss"], 0)
        later = [x for x in self.week18 if x[7] == times[-1]][0]
        self.assertEqual(teams[later[2]]["n_win"] + teams[later[2]]["n_loss"], 800)

    def test_an_earlier_week_without_a_kickoff_time_still_counts(self):
        go = games_json(2025, self.before)
        sl = self.slate(go); R.annotate(sl, go, 2025, n=600, seed=5)
        blank = copy.deepcopy(go)
        for x in blank:
            if x["week"] < 18:
                x["kickoff_et"] = None
        sl2 = self.slate(blank); R.annotate(sl2, blank, 2025, n=600, seed=5)
        self.assertEqual(sl["race"]["teams"], sl2["race"]["teams"])

    def test_empty_slate(self):
        go = games_json(2025, {x[0] for x in SEASONS["2025"]["games"]})
        sl = {"week": None, "games": []}
        self.assertEqual(R.annotate(sl, go, 2025), {"division_games": 0, "must_win": []})
        self.assertNotIn("race", sl)


if __name__ == "__main__":
    unittest.main()
