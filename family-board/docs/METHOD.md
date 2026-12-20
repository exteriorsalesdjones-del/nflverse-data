# Method

## Touchdowns
- Source: nflverse 2026 play-by-play, built from the NFL's Game Statistics & Information System feed.
- A touchdown is a play with `touchdown == 1` that is not a two-point try. Nullified plays carry no touchdown flag.
- The scorer is `td_player`: the receiver on passing TDs, the ball carrier on rushing TDs (including quarterbacks), the returner on returns.
- Types: passing, rushing, interception return, fumble return, fumble recovery, kickoff return, punt return, blocked punt or kick return.
  Unit is special teams for kicking plays, otherwise offense when the scoring team had the ball and defense when it did not.
- **Reconciliation:** for each final game, each team's 6 × touchdowns + extra points + 3 × field goals + 2 × two-point conversions + 2 × safeties (and defensive conversion returns) must equal the official final score. 137 of 137 final games through Week 10 Thursday reconcile.
  NFL.com game books were not reachable from the build environment, so the official final score is the reconciliation target.
- Records are keyed by `game_id:play_id`, so a rerun replaces corrected plays without duplicates.

## Defender responsibility
Statuses: Verified individual, Probable individual, Shared, Team or unit, Unknown.
- Proximity, depth chart, or appearing in the play text never establishes responsibility.
- The only automated source is PFR's per-game defensive charting (`def_receiving_td_allowed`). It is per game, not per play, so it is mapped to a play only when **one** charted defender accounts for **every** receiving TD the team allowed in that game. That gives a **Probable individual** (primary coverage). It stays Probable, not Verified, because coverage type, safety help and post-catch tackles are not charted.
- When several defenders were charted, the play stays **Unknown** and lists them as candidates.
- Rushing, return and recovery touchdowns stay **Unknown**: no permitted public source charts missed tackles, run fits or lane assignments by play.
- Admins can record film or charting evidence in the review queue. Observed actions and inferred assignments are separate fields; Verified requires a cited source or film timestamp; every edit keeps the prior version.

## Baseline anytime-TD model (`baseline-usage-v0.1`, research only)
1. Team implied points from the closing spread and total.
2. Expected offensive TDs = implied points × the season's offensive TDs per point.
3. Each player's share = their season expected-TD opportunity (carries and targets weighted by league TD rates inside the 10, inside the 20, and elsewhere) ÷ the team's.
4. λ = team TDs × share; P(≥1 TD) = 1 − e^(−λ). Fair odds are the American price at P.
Walk-forward test (each week predicted from earlier weeks only, players who took an offensive snap): Brier 0.138 vs 0.154 for a constant forecast; log loss 0.452 vs 0.487. It underrates low-usage players (predicted 1.6%, actual 6.4% in the lowest band), so it is not calibrated.

### Value Play gate
A candidate can be labelled Value Play only when all hold: at least 2,000 graded player-games; Brier better than constant; every calibration band with 50+ cases within 3 points; at least 200 picks with a closing price to measure closing-line value; and a live, reviewed price under 2 hours old. Today the gate fails, so the app shows research only. A week with zero Value Plays is a valid result.

### Suggested slates
3, 5 and 7 legs and the full week use one player per open game; 10 legs use one per team. The joint figure multiplies leg probabilities, which assumes independence; one-per-team slates can share a game, and the page says so. Combined sportsbook odds are never quoted.

## Picks and settlement
- Picks are keyed by week + market + player, so a member cannot pick the same player twice in a week.
- The page blocks changes after kickoff (Eastern Time). The shared store has no server clock, so the authoritative lock is the **kickoff snapshot**: after kickoff the refresh (or an admin) freezes every submitted pick for that game. Settlement counts only picks that match the snapshot; anything else is Needs review.
- Win: the player is credited with a touchdown in that game. Void: the player took no snap (house rule). Loss: played, no touchdown. Needs review: participation not yet published, or not in the snapshot.
- The price and its timestamp at submission are saved with the pick. Picks without a live or fresh price can still be submitted and carry a warning.

## Matchup adjustments (`matchup.py`) — shown, not yet adopted
- **Position factor:** touchdowns a defence has allowed to RBs, WRs, TEs and QBs, split into rushing and receiving, per game against the league rate, shrunk toward average with 16 games of prior weight.
- **Coverage factor:** the defence's charted coverage players' receiving TDs per target (PFR), shrunk with 600 targets of prior weight.
- Each player's expected touchdowns are split into rushing and receiving parts, multiplied by the factors, then scaled so the team total still equals the betting-implied total.
- **Walk-forward result (weeks 4–10, 1,899 player-games):** log loss 0.4521 usage only; 0.4524 with position factors; 0.4532 with position and coverage. With lighter shrinkage (4 games / 120 targets) both were significantly worse; heavier shrinkage converges to usage only. No setting beat usage alone.
- **Rule:** headline probabilities switch to a matchup variant only when the 90% bootstrap interval (resampling games) of its log-loss gain is above zero. The check reruns on every refresh. Until then the app shows the matchup boost as "untested".

## Defender leaderboard (`defenders.json`)
Season sums of PFR defensive charting per defender: targets, completions, yards, receiving TDs allowed, interceptions, missed tackles. Rates are shown only with 25+ targets.

## Model enhancements (`enhance.py`, model `usage-v0.2`)
Methods adapted from Cognitive Foundry (Java) and OnlineStats.jl (Julia), rewritten in Python. Settings were fixed before testing.

| Method | Idea | Walk-forward result (weeks 4–10, 1,899 player-games) |
|---|---|---|
| Recency weighting | Opportunities weighted by 0.5^(weeks ago / 4) | No effect: log-loss gain +0.1 ×10⁻³ (90% range −2.1 to +2.5) |
| Poisson-Gamma skill | Player TD factor (actual + 2) / (expected + 2) | Worse: −7.3 (−12.2 to −2.4) |
| Kalman team filter | Team multiplier on expected TDs, updated game by game | Worse: −8.0 (−13.6 to −3.1) |
| All + calibration | Above, then Platt scaling | Not proven: +7.2 (−3.7 to +19.0) |
| **Usage + calibration (live)** | Platt scaling: logistic regression on log-odds, fitted on earlier weeks only | **+11.8 (+1.9 to +21.9)** — adopted |

Platt scaling refits on all completed weeks at each refresh and only applies once 300+ earlier predictions exist. Current fit: slope ≈ 0.61, so the raw model's extremes are pulled toward the middle (low-usage players up, top favourites down). The full test table, including matchup variants, is in `validation.json` and on the This Week tab. Value Play stays off: the worst calibration band is still about 6 points off, above the 3-point bar.


## Weather (wind)

Kickoff forecasts come from the National Weather Service hourly forecast (US stadiums) or Open-Meteo (international, and fallback). Wind is the mean sustained wind from kickoff through three hours after. Outdoor games at 15 mph or more are flagged; players who score mostly by catching (at least half of their expected touchdowns from targets) are tagged "Windy". Domes are skipped and retractable roofs are shown but not flagged.

Chances are **not** adjusted for wind. `refresh/wind_study.py` (results in `refresh/wind_study.json`) joined 2000–2020 game-time station weather (ThompsonJamesBliss/WeatherData) to nflverse play-by-play 2010–2020: 4,170 outdoor team-games, 364 at 15+ mph. Passing touchdowns fall in strong wind (1.55 per team-game under 10 mph, 1.24 at 20+), but closing totals fall too, and the model takes each team's touchdowns from the betting line. A further passing-to-rushing shift fitted on 2010–15 and tested on 2016–20 (and the reverse) lowered log-likelihood in both directions (−0.020 and −0.071 per windy game, the second with a 90% interval below zero), because the shift reverses between eras. Revisit if a later season shows a stable effect.


## Referees

`research/referees.py` (results `research/referees_results.json`) and `research/referee_picks.py`. Data: every 2024 and 2025 regular-season game (272 + 272) plus 65 2026 games with a published referee; accepted penalties from nflverse play-by-play; crew = head referee.

- **Crews differ in flags.** Shuffling referees across games (2,000 times) shows real crew differences in total flags (p < 0.001, 6.5% of game-to-game variance), offensive holding (p = 0.003), personal fouls and flags on run plays. Pass-coverage flags (DPI, defensive holding, illegal contact, roughing) do not clearly differ (p = 0.11).
- **Some tendencies persist.** 2024 → 2025 correlation by crew: offensive holding 0.599, run-play flags 0.584, total flags 0.203, pass-coverage flags 0.195.
- **Crews do not move the running or passing game** beyond the betting total: rush yards p = 0.71, EPA per rush p = 0.87, pass yards incl. DPI p = 0.60, EPA per dropback p = 0.63; rushing TDs borderline (p = 0.053).
- **Small prior-season signals:** crews that called more holding in 2024 had fewer rushing TDs in 2025 (r = −0.14, 90% −0.24 to −0.04); crews with more pass-coverage flags had lower EPA per dropback (r = −0.18) and fewer passing TDs (r = −0.12). Within a game, more flags go with more passing (pass rate r = +0.22), mostly because more dropbacks create more pass-play flags.
- **Pick test:** adding pregame crew indices to v0.3c (holding and run-play flags for RB/QB, pass-coverage and pass-play flags for WR/TE) changed log loss by -0.33×10⁻³ on 2025 weeks 6–18 (4646 player-games; runners -0.51, pass catchers -0.24) and 0.08×10⁻³ on 2026 games with a known crew; every interval spans zero. **Not adopted**; crews are shown on game cards as information.
- **Crew index** (`refresh/referee_index.json`): per-game rates shrunk toward the league with 6 pseudo-games, 2026 games weight 1, 2025 0.5, 2024 0.25. Rebuild with `python research/referees.py` (needs 2024–2026 play-by-play in `.data/cache`).

## Model + market blend (adopted Nov 16 2026 for RB / WR / TE)
When a fresh FanDuel/DraftKings (or uploaded) Anytime TD price exists, the chance shown for a running back, wide receiver
or tight end is equal parts, on the log-odds scale, of the model's chance and the average raw implied chance of the
available books. Quarterbacks keep the model's chance. Test, limits and the two inputs that were tested and **not**
adopted (opponent-adjusted defense splits, role changes): `docs/IMPROVEMENTS_NOV16.md`. "Model vs price", "Above fair"
and Best Value still compare the model's own chance with the price. The refresh checks the blend on live results every
run and switches it off if it does worse than the model (`grades.json` `blend_live`).

## Chance range, betting record and exchange-fair trial (Nov 19 2026)
See `docs/BUILD_NOV19.md`. Range = logit(chance) ± 1.28 × 0.36 (`grade.RANGE`, in `slate.json` `range`), sized so about 80% of model-vs-sportsbook gaps fall inside. `grades.json` carries `betting` (live flat-bet record), `betting_backtest`, `range_check` and `blend_fair_live` (trial; not used by the app).

## Game tags: division game and must win (Dec 13 2026)
Two labels on a game. They change no chance, projection, price or pick. Code: `refresh/race.py` (the refresh writes
`division` on every game of `games.json` and `slate.json`, `must_win` on each game of the week, and `race` on
`slate.json`) and `divisionOf` / `gameTags` in `artifact/lib.js`. The check against 2002–2025 and the limits are in
`research/game_tags/NOTES.md`.

- **Division game:** both clubs are in the same division. A fact from a fixed list; the page works it out from the
  team names, so it shows without any data. In 2002–2025 division games were **not closer** than other games (average
  margin 11.5 against 11.6 points, 51.0% against 50.9% decided by 8 or fewer). They were lower scoring (43.7 total
  points against 45.0) and the home team won less often (54.4% against 56.9%).
- **Must win:** the team still has a real chance at the playoffs with a win this week (at least 10%) and next to none
  with a loss (under 5%). The refresh plays out the rest of the season 10,000 times: final games keep their results,
  each game to play gets a winner from the posted spread (or, with no spread, from each team's scoring margin so far
  plus home field), and every finished season is seeded with the NFL's tiebreakers. The two chances are the share of
  seasons in which the team made the playoffs, split by whether it won this week's game. Shown from Week 8, worked
  out before kickoff, and left as it was once the game starts. In 2002–2025 the rule would have tagged 511 teams:
  8 of the 257 that lost still made the playoffs and 82 of the 254 that won did. They won 49.7% (the spread expected
  49.0%) and went 247–251 against the spread, so the tag is **not** a reason to bet a team.
- If `race.py` is missing or the step breaks, the refresh goes on, the games show no must-win tag, and the reason is
  listed in `meta.json` → `health.problems`. Division tags still show.

## Notes from the research routine (Dec 2026, four queue entries; merged and published Dec 13)
Four sentences or tags on existing pages. None changes a chance, a price, a projection or a pick. The numbers behind
them are the research routine's, from its research log; they are quoted in the building session's notes, kept as
written in `research/research_notes/`. They were **not run again at the merge**, except where said below. The merge
checked that each note appears when it should and says what the data files say
(`research/experiments/browser_notes_check.js`).

- **2+ TD cost note** (`twoplus-note.md`). One sentence on the Week tab's 2+ TDs view and under each 2+ TD leg on
  the bet slip: 2+ TD prices have paid back far less than anytime prices for the same players this season (Weeks 10
  to 13). A cost finding, not an edge.
- **"Model only" tag** (`model-only-tag.md`). On a Week tab player row when the model + market blend covers the
  position (RB, WR, TE), the game has not started and no sportsbook price is under 2 hours old, so the chance shown is
  the model's alone. Prices are pulled about an hour before each kickoff window, so for most of the week every such
  row carries the tag. The app's own grades agree with the direction (lower is better): over Weeks 10 to 13 the
  model's log loss was 0.4868 against 0.4806 for the raw price (`grades.json` `market`, graded Dec 7); on the live
  file of Dec 13, Weeks 10 to 14, 0.4919 against 0.4843 on 791 player-games.
- **Old-prices note on the Props page** (`props-age-note.md`). A note at the top of Lines > Props when the newest
  prop prices are over 2 hours old and a game is still open. Same 2-hour rule as the tag above.
- **"Above fair" caption** (`marker-caption.md`). The player sheet's caption no longer says "the book pays clearly
  more than fair odds". It gives the marker's own graded record from `grades.json` (`betting.rules`, key `marker`):
  how often marked players scored, against what the price and the model said. With no record loaded it says "Marked
  players have scored about as often as the price said, not as often as the model said." On the live grades file of
  Dec 13 (graded 6:08 PM ET) it would read: "Since Week 10, marked players scored 24 of 133 times; the price said
  about 24, the model about 32."

## Bet slip: same-game legs and the game simulation (Dec 20 2026, queue entry game-sim)

- **What it is** (`artifact/game_sim.js`, tables in `artifact/game_sim_params.json`): when a slip has two or more legs
  in one game, the page plays that game snap by snap 10,000 times in the browser. Each team's strength is set so its
  average points match the market's spread and total; who gets the ball comes from each player's usage shares; yards,
  fourth downs, kicks and turnovers come from league tables fitted on 2023 to 2025 play-by-play
  (`research/game_sim/fit_params.py`). Nothing is sent anywhere and no data file or refresh step changes.
- **What it sets:** only how much the legs move together. Each leg keeps its own chance (the app's model for a
  touchdown, the no-margin price for a game line). The simulation gives the ratio of "all legs hit" to "legs multiplied"
  for those exact legs, and the slip's chance is the legs multiplied, times that ratio.
- **Where the headline uses it:** only the shapes that were closer than multiplying on 2026 games: one anytime
  touchdown with one game line (the over or under, either team's spread, either team's moneyline); two teammates'
  touchdowns with the total; one touchdown with the scorer's own team's spread and the total. The slip then shows the
  simulated chance with a "game simulation" tag, the multiplied chance underneath, and no "per unit" line (the legs'
  prices multiplied are not a same-game price).
- **Everything else stays multiplied.** Two touchdown scorers, three teammates, and a spread or moneyline with the
  total were tested and the simulation was not closer, so its figure is shown as "research only". Any other mix (a
  2+ touchdown leg, a prop, a touchdown with the other team's spread and the total) was not tested, and the slip says
  so.
- **The test** (`research/game_sim/backtest.js`, `score.py`, saved results `results_2026_w1_15.json`): 210 finished
  2026 games through Dec 19 (every finished game with saved pregame chances; three of them from Week 15), league tables
  from 2023 to 2025 only, usage from earlier games only, closing lines. A shape passes when the 90% interval of its
  log-loss gain over multiplying, resampling whole games, sits above zero. Run again at the merge from public nflverse
  data (`rerun_dec20_results.json`): same counts, hit rates and passing shapes.
- **Limits:** one season of games, and 2026 overs hit about 54% of the time. For a touchdown with the over the
  simulation's chance averaged about 1.25 times the multiplied one, and it actually happened about 1.4 times as often.
  The test used who actually played, which the app only learns from inactive lists. No same-game parlay prices were
  collected, so nothing here has been tested against a sportsbook's price. Saved slips are unchanged: they still store
  the multiplied chance.
