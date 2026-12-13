# Game tags: division games and must-win games (Dec 13 2026)

The owner asked for two labels on a game: one for division games ("New England at Miami is an AFC East game"), with
the idea that those games are more competitive and closer, and one for teams that must win to get into the playoffs.

Both are **labels**. They change no chance, projection, price or pick anywhere in the app. This folder holds the check
of both ideas against past seasons; the code that writes the tags is `refresh/race.py`.

- `tags_history.py`: the check. `python3 -I tags_history.py <games.csv> [out.json] [runs per week]`. Input is the
  public nflverse schedule file (`games.csv`: every game since 1999 with final score, closing spread and total).
- `tags_history.json`: its output for regular seasons 2002–2025 (the eight-division era), 6,223 games, 4,000 season
  run-throughs per week. Every number below and every number in the app's "How this works" section is from this file.

## Division games

A division game is one between two clubs of the same division: a fact, from a fixed list of 32 clubs in
`refresh/race.py` and `artifact/lib.js` (the two lists are compared in `tests/game_tags.test.js`). On 6,495 games
from 2002 to 2026 the list agrees with the schedule file's own division flag every time.

Were they closer? **No.** 2,304 division games against 3,919 others:

| | Division | Other | Difference, 90% range |
|---|---|---|---|
| Average winning margin | 11.46 | 11.61 | −0.54 to +0.24 points |
| Decided by 8 or fewer | 51.0% | 50.9% | −2.4 to +2.6 points |
| Decided by 3 or fewer | 23.2% | 23.5% | |
| Average total points | 43.66 | 45.03 | −2.01 to −0.74 points |
| Home team won | 54.4% | 56.9% | −4.5 to −0.6 points |
| Favorite won | 67.4% | 66.4% | |
| Underdog covered the spread | 51.4% | 50.5% | |
| Went under the total | 51.7% | 49.7% | |
| Average miss of the spread | 10.05 | 10.38 | |

The ranges for margin and one-score games sit on both sides of zero: no sign that division games are closer. Two
things do differ: division games were **lower scoring** by about 1.4 points, and the **home team won less often**
(about 2.5 points less). 2015–2025 alone shows the same pattern (margin 11.05 against 11.17; totals 44.82 against
46.03; home team 53.3% against 55.0%, that last range now reaching zero).

The betting lines already know both differences (the average total and spread are set lower for these games), so
neither is a reason to change a pick. `docs/LINES_EDGE_NOV18.md` looked at division unders and division underdogs
against the line before: slightly above half in 2015–2023, below half in 2024–2026. Nothing was adopted then or now.

## Must-win games

### What the tag means

A team is tagged when it still has a real chance at the playoffs **with a win** this week (at least 10%) and next to
none **with a loss** (under 5%). Shown from Week 8 on, on the current week's games only.

The two chances come from playing out the rest of the season 10,000 times:

1. Games already final keep their results.
2. Each game still to play gets a winner at random. The win chance comes from the posted point spread where the
   schedule file has one (`normal(spread / 12)`), otherwise from each team's rating (season scoring margin divided by
   games played plus 6, so a short record counts for less) plus 2 points for the home team. Each run also moves every
   rating by a random amount (3 points), because a record so far is only a rough guide to how good a team is.
3. Each finished season is seeded with the NFL's tiebreakers: head to head, division record, common games,
   conference record, strength of victory, strength of schedule, then a coin flip.
4. For each team, the runs are split by whether it won this week's game. The share of each half in which it made
   the playoffs is its chance "with a win" and "with a loss".

Games that kick off at the same time are worked out together, from the results known before that kickoff and the
posted spread of only those games. So a tag can move with the line until kickoff and is left as it was afterwards.

### Checks of the method (2002–2025)

- **Seeding.** From each season's real results, the code reproduces the playoff field, the byes and the wild-card
  matchups in 24 of 24 seasons. No playoff spot in those seasons needed a tiebreaker past strength of schedule.
- **One game.** Log loss on 4,377 games (Week 6 on): closing spread 0.6008, the ratings used here 0.6266, home field
  only 0.6853, coin flip 0.6931. The ratings are a clear step below the spread, which is why the spread is used
  wherever one is posted.
- **Settings.** For turning a margin into a win chance, 11 and 12 points were the best of 11 to 16 on closing
  spreads (log loss 0.6090 and 0.6092); 12 is used. Home field of 2 points and "plus 6 games" were the best of the
  grid tried (2.0 and 2.5 points tie). These were chosen on the same seasons they are reported on, so they are a fit,
  not an out-of-sample result.
- **Playoff chances.** 7,840 team-weeks, Week 8 on. Brier score 0.0954. On 2015–2025: 0.0952 with the per-run rating
  movement, 0.0965 without it, 0.0977 for a coin flip with home field, 0.242 for always saying the base rate. So the
  ratings add little over a coin flip for the rest of the season; most of the information is in the standings and
  the schedule. What the chances said against what happened:

  | Said | Team-weeks | Average said | Happened |
  |---|---|---|---|
  | 0–1% | 2,096 | 0.1% | 0.1% |
  | 1–5% | 650 | 2.7% | 2.2% |
  | 5–15% | 690 | 9.5% | 13.0% |
  | 15–30% | 692 | 22.1% | 27.6% |
  | 30–50% | 720 | 39.9% | 41.1% |
  | 50–70% | 655 | 60.2% | 56.0% |
  | 70–85% | 560 | 77.7% | 73.6% |
  | 85–95% | 526 | 90.3% | 87.8% |
  | 95–99% | 372 | 97.2% | 96.0% |
  | 99–100% | 879 | 99.9% | 100% |

  The middle is a few points too timid (5–30% said, a little more happened; 50–95% said, a little less happened).
  The low end, which the tag leans on, was close.

### What the rule would have tagged (2002–2025)

Rule used: chance with a loss under 5%, with a win at least 10%.

- 511 team-weeks, about 21 a season, rising through the year (31 in Week 8, 91 in Week 17).
- **The label held.** Of the 257 tagged teams that lost, 8 still made the playoffs (3.1%; the average chance given
  was 2.1%). Of the 254 that won, 82 made it (32.3%; the average chance given was 26.7%).
- **Needing the game did not help them win it.** They won 254 of 511 (49.7%); the closing spread expected 49.0%.
  The difference is +0.7 points, 90% range −1.8 to +3.4.
- **Or cover.** 247–251 against the spread (49.6%, 90% range 46.3% to 53.1%; 13 pushes).
- 53% of the tags were in division games, and 29 games had both teams tagged.

Other rules tried (all in the JSON): a stricter win side (at least 15%) tags 292 team-weeks and would have tagged
nobody in Week 14 of 2026; a looser loss side (under 10%) tags 648. None of them shows tagged teams beating the
spread. The 5% / 10% rule was picked for what the label claims (almost out with a loss, still alive with a win), not
for a betting result.

## Limits

- The chances are estimates from a simple model. A team shown at 2% with a loss is not eliminated.
- No game is played out as a tie.
- Ties in the standings that survive strength of schedule are settled by a coin flip; the NFL goes on to points
  scored and allowed.
- The history check used closing spreads and took a whole week as one step. The live tags use the spread posted at
  refresh time and work one kickoff time at a time.
- 10,000 run-throughs: each half (won, lost) has about 5,000, so a chance near 5% carries about ±0.5 points of
  sampling noise (90% range). A team right at a line can be tagged at one refresh and not the next when the spread moves.
- Must-win tags exist only for the current week's games and only from Week 8.
- "Must win" is about making the playoffs. It says nothing about seeding, a division title or a first-round bye, and
  nothing about a team that is already in or already out.

## The refresh step, tried in a scratch folder (Dec 13)

`refresh/build_data.py` was run twice from start to finish on the repository's cached source files (Week 11 of 2026),
with the network switched off and the output in a scratch folder: once with `race.py`, once without it.

- With it: `game tags: {'division_games': 3, 'must_win': []}`, 96 division games marked among the 272 in
  `games.json`, a `race` block with 26 teams in `slate.json`. About 8 seconds longer.
- Without it: no tag field anywhere, one line in `meta.json` → `health.problems`, `health.ok` still true.
- Every other field of every output file is the same in the two runs apart from the run's own timestamps.

On the live data of Dec 13 (Week 14, read from the live app and annotated in a scratch copy): three division games
(NO at CAR, LAC at LV, LA at SF) and one must-win team (HOU at WAS: 11% with a win, 2% with a loss). 13 seconds.

## Not tested

- Whether either tag helps any pick, projection or lineup. Nothing in the app uses them for that.
- The tags on a real refresh by the scheduled task (it starts using `race.py` only after the source copies are
  published and the runbook's new step is followed).
- The page inside claude.ai (the browser check runs the built page against a stand-in for the claude.ai runtime).
