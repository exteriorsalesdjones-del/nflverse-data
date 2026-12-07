# DFS lineup tool: research log

Purpose: find out, from published research and from our own data, how good DFS lineup tools are built, and turn what
holds up into tested improvements for the weekend of Dec 5-6 2026. Three runs a day, Nov 29 through Sat Dec 5.

Rules for every run
- One focused topic per run: the owner's priority items A, B and C first, in that order, then the next unfinished
  item in the agenda below.
- Sources with links. Say whether a page was read directly or only through search summaries.
- If our own data can test the idea, test it on games the model has not seen and write down the numbers.
- End each entry with a decision: **adopt**, **test more**, or **drop**, and update the changes queue.
- Commit locally only. No push, no publish, no changes to scheduled tasks, database rules or production data without
  the owner's explicit say. No purchases. Feed requests: none without the owner's approval.
- Never describe an untested idea as an improvement.

## Owner's priority items (added Mon Nov 30 2026, 11 PM ET; worked before the rest of the agenda)
| # | Topic | Status |
|---|---|---|
| A | Game-script builds: the owner picks a script for a game (home controls, away controls, shootout, low-scoring) and a set of 3 to 5 lineups spreads across scripts, each lineup labeled with its script | **decided (runs 6 and 7): adopt.** On 1,538 past games a set spread over the scripts had the better best lineup by 3.4 points. **Built Dec 3 (run 12); live since Version 193 (Thu Dec 3)** |
| B | Showdown rules: no defense with the opposing quarterback as captain; no two running backs from the same team; captain chosen by ceiling within the script | **decided (run 7):** one back per team passes (adopt); the defense rule and the ceiling captain did not pass (not defaults; the defense rule can be an off-by-default switch). **Built Dec 3 (run 12); live since Version 193 (Thu Dec 3)** |
| C | Learning loop: the owner records each contest's winning lineup; each week the app compares it with its own builds; settings change only when several weeks agree | **Built Dec 3 (run 13)**, as decided in run 8: a "Learning from results" section on the DFS tab. The weekly check runs in the page on request; Week 12 is on record (1 of the 6 weeks the rule needs). In the app: live since Version 193 (Thu Dec 3) |

Each idea is tested before it is adopted; what passes is implemented on Thursday as planned.

**First test case: Mon Nov 30 2026, CAR @ TB Showdown.** As the owner reported it: Carolina won 38-20, and the winning
lineup had Chuba at captain, Bryce Young, Coker, the Panthers DST, Bucky and Mike Evans.
- Read as: Chuba Hubbard (CAR RB, captain), Bryce Young (CAR QB), Jalen Coker (CAR WR), Panthers DST, Bucky Irving
  (TB RB).
- **The sixth player was Mitchell Evans** (CAR TE, $2,400), not Mike Evans, who was not on the DraftKings slate. With
  him the six cost exactly $50,000, score 179.46 by our grading, and are the single best lineup that could be built
  for this game (run 6, exact search). The owner has not said otherwise.
- What the app had kept before kickoff (projection / ceiling): Hubbard 17.4 / 28.5, Irving 18.3 / 30.0, Young
  15.3 / 23.3, Coker 9.1 / 16.1, Panthers DST 6.1 / 11.1, Mitchell Evans 3.5 / 7.0.
- Checked Dec 1 (run 6): the schedule file has Carolina 38, Tampa Bay 20. Scored: Hubbard 47.0 (70.5 as captain),
  Irving 32.7, Coker 31.2, Young 23.2, Panthers DST 11.0, Mitchell Evans 10.9. Not checked against a published
  source for the contest itself.

## Agenda
| # | Topic | Status |
|---|---|---|
| 1 | How lineup tools are built: the published methods (this entry) | done Nov 29 |
| 2 | Projections from sportsbook player props: method, and a test design using the feed's free history of finished games | method built Nov 29 (run 2); first grade Nov 30 (run 3, 50 players): market slightly closer, not settled |
| 3 | Grade Week 12: projections vs results by position, floor/ceiling coverage, starters (when nflverse posts Week 12 stats) | done Nov 30 (run 3): 15 of 16 games graded, benchmark against DraftKings' season average, lineup builder replayed on 14 real slates. Repeats every week from the archive |
| 4 | Ownership: what drives it, free ways to estimate it, and whether any free realized-ownership data exists | done Nov 30 (run 4): the free source of real ownership is DraftKings' own contest standings file, which only an entrant can download |
| 5 | Lineup-to-lineup diversity: shared players vs correlation of simulated scores (Hunter, Vielma, Zaman) | done Nov 30 (run 5): a cap on score correlation beat the shared-player limits on multi-game slates and lost on single games |
| 6 | Stacking rules: QB + 1 or 2 teammates, bring-backs; effect on our simulated ceilings and on real past weeks | done Dec 2 (run 11): on 101 real weeks the same lineup reached the top 1% about 25% more often with one teammate of its quarterback and 60% more often with two. A forced rule costs about what that is worth, so the builder keeps deciding. The simulation credits a stack with about 60% of its real worth |
| 7 | The assumed field: opponent-lineup models (Haugh and Singal's Dirichlet model) without real ownership | partly done Nov 29 (run 1b): field rebuilt to a realistic spread. Run 4: its combined ownership of the real Week 12 winning lineup was 107% against a published 129%; it cannot put one player above about 40% and real chalk reached 65-71% |
| 8 | Historical salaries for a real backtest: free archives, what this environment can reach, and archiving our own each week | our own archive built Nov 30 (all 18 Week 12 DraftKings slates kept). Free archives looked for Dec 2 (run 11): RotoGuru lists weekly DraftKings salaries, by search summaries only through 2021, and its site is not on this environment's allowed list. Not needed this week (run 11's test needs no salaries) |
| 9 | Small sets (1-5 lineups): single-entry, 3-max and 5-max strategy vs mass multi-entry | done Dec 2 (run 9): each added lineup is worth about the same as the one before; the limits only matter at five lineups; for one lineup the highest projection is as good as the tournament pick |
| 10 | Showdown / single game: captain choice, duplication, kickers and defenses | |
| 11 | Defense and kicker projections: what predicts them (our kicker model has no skill) | |
| 12 | Quarterbacks and injuries: starter detection, backups stepping in, late-week news | done Dec 2 (run 10): players listed Out keep a full projection unless the salary file removes them; Questionable players score about 70% of normal (tested); the weekend's injury report reaches the app only on Sunday morning. Run 9's Seattle quarterback note is corrected there |
| 13 | Late swap strategy and the FLEX spot | |
| 14 | Contest selection: rake, field size, payout shape, bankroll for a small player | built Dec 2 by the owner's other chat (contest finder on the DFS tab: fee bands, house cut, payout shape); not researched or tested in these runs |
| 15 | Outcome curves: are our floors/ceilings right for stacks (lineup level), not just players | done Dec 2 (run 11): the simulated ceiling of a stack's combined score holds on real games (15.2-15.5% above it, target 15%). The highest-projected players' curves are about 9% too wide, so a lineup's total swings 26.6 points in the simulation against 24.7 in real weeks |
| 16 | Thursday: implement the queued changes that passed their tests | in progress. Run 12: items A and B. Run 13: item C, the injury-report rules, the stricter quarterback rule and the truthful source label. Run 14: the measured stack numbers, the missed-games flag, the score rule for sets of five (as a choice, not the default: see run 14) and DraftKings' season average in the archive. **Not built before the freeze:** the two simulation accuracy fixes, the exact single-game search for builds, the standings reader (reasons in run 14) |
| 17 | Friday: re-test everything, freeze, prepare the publish list | done Dec 4 (run 15): the live page had been replaced by another session's build, so the frozen build is the merge of both; every suite re-run on it; the publish list is in run 15. Run 16 (1:42 PM): the live page is unchanged, all 19 weekend slates build on Friday's data, and one sentence on the injury line was added (statuses for Sunday's teams are not published until Friday afternoon). Run 17 (7:42 PM): the other session had published again (build styles, one kicker per team); merged a second time, every suite re-run, the publish list is in run 17 |
| 18 | Saturday: final summary: what improved, what did not, what awaits "push and publish" | Run 18 (7:42 AM): the injury rules checked on Friday afternoon's real statuses, before the refresh. Run 19 (1:42 PM): the 8:40 AM refresh brought the statuses to the live app; the live page and the frozen page both handle them. **Done Dec 5 (run 20, 7:42 PM): the final summary is the last entry of this log** |

## Changes queue
Status at the end of the research week (Dec 5): rows marked "built Dec 3 (run 12)" or "(run 13)", and everything
built before Dec 3, are in the app (Version 193 or earlier). Rows marked "(run 14)" are local and wait for "push and
publish". The final summary at the end of this log lists both. **Published Sun Dec 6 (last entry of this log):**
from then on the rows marked "(run 14)" are in the app too.
| Change | Evidence so far | Status |
|---|---|---|
| Quarterback starter fix (traded players dropped; starters from DraftKings salaries) | Bug reproduced and fixed; regression tests | live since Version 160 |
| "Highest ceilings" goal | Tests pass; ceilings 164 vs 157 for the default set on the Week 12 slate | live since Version 160 |
| Report every number on simulated slates not used to build or choose the lineups | Numbers judged on the choosing slates were overstated (top-slice rate by about 0.6-0.7 points of roughly 3; ceilings by 0.1-1.9 points) | live since Version 163 |
| Realistic assumed field (own opinions and short lists; ignores your locks) | Old field had one player in 100% of its lineups and used 38 players; new one 37% and 105 | live since Version 163 |
| Keep the overlap and exposure limits by building strong lineups for each later spot | Limits were being loosened in 10 of 10 runs; now 0 of 10 | live since Version 163 |
| Default limits: share up to 6 of 9 and a player in up to 4 of 5 (single game: 4 of 6, 5 of 5) | Grid test on fresh slates, run 1b | live since Version 163 |
| Judge aggressive picks on what they add to the set | +0.2 to +0.8 points for "at least one in the top slice", not reliably above noise | kept (does no harm), not claimed as a gain |
| Aggressive rule based on overshoot above the field's 95th percentile | No better than the current rule on fresh slates | **dropped** |
| Spread exposure sit-outs evenly across the set | No reliable change in the weakest lineup | **dropped** |
| Swap-search that climbs toward a higher lineup ceiling | Fresh-slate ceiling unchanged (161.4 vs 161.6); only the overstatement grew | **dropped** |
| Optional stack rule for aggressive and ceiling builds | Run 1c: QB + 1 changes nothing (the builder already stacks); QB + 2 lowers projection with no clear gain at the top. Run 11: on real results a stack is worth more than the simulation credits, but a forced rule costs about that much projection (see the rows added in run 11) | live since Version 163, off by default; **stays off by default** |
| Projection model v2: defense against the position, and game line x own usage | Run 1c: +0.25% (2023-2025) and +0.82% (2026) of squared error removed, both intervals above zero | live since Version 163 |
| One model of fantasy points instead of a stat line; starting quarterback's efficiency for his receivers | Run 1c: no gain | **dropped** |
| Blend sportsbook prop lines into projections | Run 3, 50 players in 4 games: typical miss app 4.79, market 4.62, 50/50 blend 4.66. The blend's gain over the app just clears zero (90% interval). One week. Practical limit: under the one-pull rule lines arrive about an hour before kickoff, and the refresh builds projections before it pulls prices | test more: every week from the archive; no feed requests asked for |
| Archive each week's salaries and pre-kickoff projections, and grade them after the games | No free salary + ownership history found; our own archive is the reliable route. Built Nov 30: archive, grading, scores on saved lineups, report card | **built Nov 30**, local; needs publishing before Tue Dec 1 8:40 AM ET or Week 12's slates are overwritten |
| Ownership estimate from salary, projection and position | Needs realized ownership to fit and check. Run 4: none free in bulk; a contest standings file gives it for one contest | blocked until a standings file is on hand |
| Replay the lineup builder on each graded week's real slates (`research/dfs_replay.js`) | Run 3: works on 14 Week 12 slates in under a minute | **adopted** as a weekly measurement (research only, nothing in the app) |
| Keep DraftKings' season average with each archived salary row | Run 3 used it as a benchmark for Week 12 from a one-off copy; the archive does not keep it | **built Dec 3 (run 14):** slate rows written from now on end with it (`dk_avg`); rows already kept are unchanged |
| Change a goal's rule or the projection by position because of Week 12 | Run 3: the three goals did not separate on real results; Week 12's position gaps (QB, RB, TE) are within one week's noise and absent over 2026 Weeks 1-11 | **not now**: look again after Week 13 |
| Read a DraftKings contest standings file: real ownership, the real spread of scores, the user's real finish | Run 4: the file exists and is free to any entrant for about 10 days; its layout is known from DraftKings' help pages and open-source readers, not yet from a real file | **not built (run 14):** still no real file to confirm the layout. Keep only percentages and score levels, never other entrants' names |
| Let the assumed field pile onto an obvious play (above 40% on one player) | Run 4: real chalk reached 65-71% in Weeks 10-11; our field tops out near 31% | test more once real ownership is on hand; no change on anecdotes |
| Multi-game slates, sets of five: replace the rule "no player in all five lineups" with "two lineups' simulated scores correlate at most 0.65" (the fixed numbers stay as options) | Run 5: on 4 Week 12 slates x 2 plans, "at least one lineup in the top slice" rose in 8 of 8 cells (+0.5 to +1.4 points on about 14-24%). Run 9, Week 13 (new slates and projections): ahead in 4 of 4 cells but by less (+0.05 to +0.44), clearly in 1; cash coverage level on average over the 12 cells (+0.1, from -1.1 to +0.8). With 2 to 4 lineups it did nothing on large slates and lost on small ones (-1.08 ± 0.24 on a 3-game slate), because the app has no exposure rule to replace there. Simulated slates and the assumed field only; real Week 12 points showed no difference either way | **built Dec 3 (run 14) as a choice, off by default.** The check of the built version on Week 13 was level on the main slate (-0.07 ± 0.19, -0.15 ± 0.22) and ahead on the Thursday-to-Monday slate (+0.74 ± 0.18, +0.45 ± 0.25), which did not meet the bar for a default. Test more: new weeks' slates. Sets of 2 to 4: no change |
| Single-game slates: the same correlation cap | Run 5: worse on 2 of 4 games (top slice -2.3 to -2.7 points, cash coverage -7 to -10), level on the other 2: lineups from one game move together by nature | **dropped** for single games |
| Remove the limits altogether | Run 5: top slice up a little, cash coverage down about 1 to 2.5 points everywhere | **dropped** as a default (still available by raising both limits) |
| Game-script builds (owner's item A): pick a script per game; lineups built from projections multiplied by the measured lift for each role under that script; each lineup labeled | Run 6: lifts are large and stable (2021-2026, and 2026 alone). On 11 real single games a set spread over four scripts had the higher best lineup in 8, by 1 point on average: not separable from chance | **adopt, build Thursday (#16)**: run 7's larger test passed. Captain inside a script lineup by script-adjusted projection (ceiling was no better). **Built Dec 3 (run 12); live since Version 193 (Thu Dec 3).** Re-test with the app's own builder on Week 12's 11 real single games: the script five's best lineup scored 99.5 against 100.8 for the usual five (-1.3 ± 3.9), level within noise. Offered as the owner's choice; not claimed as better than the usual build |
| Exact search for the best single-game lineup | Run 6: the app's solver missed the true highest-projection lineup in 4 of 11 slates (by 0.5 to 0.9 points) and the true best in hindsight in 2 of 11 | **not built for one-off builds (run 14):** the exact search is in the engine since run 13 (the weekly check uses it) but has not been timed on a phone |
| Single-game slates: at most one running back per team (owner's item B) | Run 7, 979 lineups with two backs from one team: the one-back version scored +1.15 ± 0.40 real points and reached 80% of the best possible 23.3% of the time against 20.7% | **built Dec 3 (run 12); live since Version 193 (Thu Dec 3):** on by default for single games, with a switch. With the app's builder on 11 real slates: best of five +1.08 ± 1.15 |
| Single-game slates: no defense beside the opposing quarterback at captain (owner's item B) | Run 7, 431 such lineups: without that defense -1.4 ± 0.58 real points, near-best 18.3% against 20.4% | **not a default. Built Dec 3 (run 12); live since Version 193 (Thu Dec 3),** as a switch that is off unless the owner turns it on. With the app's builder on 11 real slates it cost 1.90 ± 1.01 points on the best of five |
| Single-game slates: captain chosen by ceiling instead of projection (owner's item B) | Run 7, 1,538 games: lineup -1.31 ± 0.28 real points, near-best 25.9% against 27.5% (the ceiling captain is the game's top scorer a little more often, 23% against 20%) | **dropped** |
| Learning loop (owner's item C): record winning lineups; weekly replay of the settings on every archived slate; propose a change only when 5 of the last 6 weeks agree and the pooled range is above zero; the owner applies it | Run 8, replayed over 102 past weeks: that rule proposed the truly good big change 90% of the time and the two truly bad ones 0%. "3 of the last 4 weeks" proposed a bad one 17% of the time. Judging from one contest a week, or from what winners looked like, did not work | **built Dec 3 (run 13)**; the weekly check takes about half a minute for a week of slates |
| One lineup (single entry): pick it by its chance of a top finish instead of by projection | Run 9, 6 slates: the tournament pick against the highest-projection lineup, chance of the top 1%: -0.29, +0.09, +0.07, +0.13, -0.11, -0.13 points (each ± about 0.14); the "balanced" pick -0.18 on average | **no change.** For one lineup the highest projection is as good as anything the builder finds. Not claimed as a gain |
| Take a player out of the lineup pool when this week's injury report lists him Out or Doubtful, whatever the salary file says | Run 10: 332 such player-weeks 2021-2026, 0.3% played. Today only the salary file's tag removes a player; in Week 12 eleven players the app's own data listed Out carried full projections (up to 20.5 points) | **built Dec 3 (run 13)**: only on a report for the slate's own week; in Week 12 that was 18 players, none played, 132 projected points removed |
| Count a Questionable running back, receiver or tight end at 70% of his projection, labeled, with a switch | Run 10: fitted on 2021-2024 (503 player-weeks: 0.69 of the usual level); checked on 2025-2026 (146): 15.6% of squared error removed (90% range 5.9% to 25.9%), 75% played, 72% of the usual points | **built Dec 3 (run 13)**: 70%, labeled with the number before it, switch on the slate step; only on a report for the slate's own week |
| Say which week's report a status comes from; show last week's "Out" as "out last week, no new report yet" instead of "Out" | Run 10: early in the week the app carries last week's report. Of 408 players listed Out the week before and still on the team, 41% played the next game (32% of their usual points) | **built Dec 3 (run 13)**: the projections file now records the report's week; last week's statuses read "listed Out in Week 12; no report yet for Week 13" and change nothing |
| Page: withdraw a quarterback's projection whenever DraftKings prices a teammate quarterback higher (today only when 12% higher), and name the source truthfully | Run 10, Week 12: DraftKings' dearest quarterback was the main passer on 24 of 24 teams, including all 5 where the gap was under 12% (Seattle's Lock slipped through at 10%). This week the file says "DraftKings salaries" for San Francisco and the Chargers while projecting the other quarterback | **built Dec 3 (run 13)**: any dearer teammate; the file's source label now says when DraftKings' starter was passed over because the report lists him out |
| Flag a player who has missed his team's recent games ("has not played since Week 7") | Run 10: back with no flag after 1, 2, 3+ missed games (208, 68, 78 player-weeks) they scored 78%, 72%, 77% of their average against 90% for players who had not missed; 85-91% played | **built Dec 3 (run 14):** flag and a line on the slate step, no number applied. A discount: test more (small samples) |
| One full refresh on Saturday morning | Run 10: game statuses for Sunday's teams are published Friday afternoon, after the Friday 8:40 AM refresh; the next full refresh is Sunday about 10 AM ET. A lineup built on Saturday sees no Out or Questionable tags from the report | **done Dec 3:** the owner said yes. The weekly full refresh now runs Tuesday, Friday and Saturday at 8:40 AM ET (one field of its schedule changed; its instructions and the hourly task are untouched). It asks the price feed for nothing extra: the price step only contacts the feed when a kickoff slot is due. To check on Sat Dec 5: that the run happened and Friday's game statuses reached the app |
| A default stack rule for tournament lineups (QB + 1 or QB + 2 on every lineup) | Run 11. Worth on real results, 101 weeks, same lineup with and without the stack: QB + 1 is worth 1.9 points of score at the top 1% (1.3 to 2.4), QB + 2 4.2 (3.1 to 5.3). Cost with real salaries, 4 slates: the set's average projection falls 0.4 to 0.95 points (QB + 1) and 1.1 to 3.7 (QB + 2). Gain minus cost by slate: QB + 1 +0.1, 0.0, +0.5, -0.3; QB + 2 -1.3, 0.0, -0.5, +0.6. In the simulation, with or without the two corrections below, no rule beat "builder decides" | **no change.** The rule stays an option |
| Simulation: give the quarterback's second wide receiver and first tight end their own tie with him (0.32 and 0.25; today every wide receiver after the first shares 0.23 and every tight end 0.19) | Run 11, each season from the other five: real tie with the second receiver 0.32 (0.30 to 0.35), third and later 0.18, first tight end 0.25, later tight ends 0.12. Both having a big game together: real 4.85% for a quarterback and a second usable receiver, today's table 3.66%, finer table 4.12%. The simulated worth of a double stack moves from 2.6 to 2.8 points against 4.2 real. Lineup sets built with it were no better on fresh slates (-0.3 to -0.7 points of top-1% chance on 4 slates, each within noise) | adopt as an accuracy fix. **Not built before the freeze (run 14):** build after the weekend, with the builder comparison first. No lineup gain shown or claimed |
| Outcome curves for the highest-projected players: ten ranges instead of seven, and beyond the last range the upper half widens with the square root of the projection instead of in proportion | Run 11, each season from the other five, 3,585 player-games projected at 20+ (QB), 14+ (RB), 16+ (WR), 11+ (TE): results above the ceiling 13.6% today, 14.8% with the change (target 15%); above the 95th percentile 3.7% and 4.3% (target 5%); simulated spread 9% too wide today, 4% with the change. Everyone else unchanged (15.3%, 5.2%). A lineup's swing around its projection: real 24.7 points, simulated 26.6 today and 25.5 with both corrections | adopt as an accuracy fix. **Not built before the freeze (run 14):** build after the weekend; compare the builder's sets on fresh slates first. Shown ceilings of top players and of lineups come down a little (2 to 4 points on a lineup on the four test slates) |
| Show the measured stack numbers beside the stack option on the DFS tab | Run 11: at equal projection, top 1% of comparable lineups 0.75% with no stack, 0.93% with QB + 1, 1.19% with QB + 2, 1.32% with QB + 2 and a bring-back (real results 2021-2026); what a rule costs in projection is shown by the build itself | **built Dec 3 (run 14)** |
| Make shared big games more likely in the simulation than one tie number allows | Run 11: after both corrections a double stack is still worth 1.5 points more on real results than in the simulation (0.4 to 2.6), and a quarterback and his receiver both have big games more often than the simulation's method gives even at the right tie (5.3% against 4.7%) | **test more, after the weekend.** Not built |

---

## Run 1 — Sun Nov 29 2026, 5:45 PM ET — the published methods
Read through search summaries only (this environment cannot open most sites directly).

**What the two main academic papers say**
- *Picking Winners in Daily Fantasy Sports Using Integer Programming* (Hunter, Vielma, Zaman;
  [arXiv 1604.01455](https://arxiv.org/abs/1604.01455v3)). Goal: maximise the chance that at least one entry wins a
  top-heavy contest. Entries are built one at a time: each is the highest-projection lineup that has at least a
  minimum variance and at most a maximum correlation with the entries already built. Their code is public.
  Tested in hockey and baseball, not football.
- *How to Play Fantasy Sports Strategically (and Win)* (Haugh and Singal, Management Science 2021;
  [SSRN 3393127](https://papers.ssrn.com/abstract=3393127),
  [INFORMS](https://pubsonline.informs.org/doi/pdf/10.1287/mnsc.2019.3528)). They model the opponents' lineups (a
  Dirichlet model of who the field picks) and choose lineups against that field, for double-ups and for top-heavy
  contests; tested on the 2017-18 NFL season. Their opponent model needs ownership estimates.

**What practitioners and tool makers say**
- Stacking: one analysis of 452 top-10 Milly Maker lineups found a quarterback with no teammate in 6.4% of them
  versus 17.4% of all entries, and a quarterback with two teammates in 41.2% versus 28.9%
  ([Establish The Run](https://establishtherun.com/?p=265833)). 4for4's correlation work has QB with his WR1 as the
  strongest pairing, and quarterbacks correlated with the opposing passing game
  ([4for4](https://www.4for4.com/fantasy-football/2018/preseason/definitive-guide-stacking-draftkings)). A FanDuel
  study found RB + own defense only a modest gain
  ([FanDuel Research](https://fanduel.com/research/fantasy-football-stacking-guide-examining-hit-rates-and-correlations-in-breakout-games)).
  Our own measured correlations agree in direction: QB-WR1 0.37, QB vs opposing defense -0.41, RB with own defense ~0.
- Contest simulators grade each lineup against a simulated field inside the contest's payout table, and discount
  lineups likely to be duplicated; the field is built from ownership projections, and "your EV is only as honest as
  the ownership you feed it" ([SaberSim](https://support.sabersim.com/en/articles/12079199-how-contest-sims-work),
  [Stokastic](https://www.stokastic.com/articles/dfs-strategy/how-expected-value-works-in-dfs),
  [RotoGrinders SimLabs](https://rotogrinders.com/articles/dfs-sims-faq-3952660)).
- Ownership: salary is the strongest single driver, then projection relative to what the salary implies
  ([PFF](https://www.pff.com/news/fantasy-football-identifying-the-stats-that-drive-dfs-ownership-at-the-quarterback-position)).
  No published ownership model with a specification we could copy. Realized ownership history is sold (FTN, back to
  2020); none found free.
- Projections from sportsbook props: often said to beat other inputs, and several outlets build them, but nothing we
  found measured it ([Fantasy Six Pack](https://fantasysixpack.net/player-props-vs-fantasy-projections-what-actually-lines-up/),
  [Establish The Run](https://establishtherun.com/why-nfl-season-long-player-props-can-mislead-fantasy-football-drafters/)).
  Limits named: not every player has a line, not every scoring stat has a market, committee backfields.
- Open-source optimizer features to compare against ours: per-player and team exposure limits, stack rules by
  team / position / game, restrictions on opposing players, late swap
  ([pydfs-lineup-optimizer docs](https://pydfs-lineup-optimizer.readthedocs.io/en/stable/rules.html)).
- Historical data: salaries and fantasy points are said to be free at rotoguru.net (not verified from here); paid:
  SportsDataIO, FTN. No free set with salaries, ownership and contest results together.

**What this means for our tool**
- Our approach (candidates from simulated slates, greedy set selection with overlap and exposure limits) is the same
  family as Hunter, Vielma and Zaman's. Two differences worth testing: they cap *correlation* between entries, we cap
  shared players; and they require a minimum variance per entry, we score on tail finishes.
- The weakest part of our tool is the assumed field. Both papers and every commercial simulator build the field from
  ownership. Without ownership data our finish rates can rank lineups but cannot be turned into expected value. The
  screen already says this; the research confirms it should keep saying it.
- The cheapest real validation available to us is our own: archive each week's salaries and builds, then grade them.

**Decision:** test more (items 2, 5, 6, 8 in the agenda carry the specific tests). Nothing adopted from this run.

---

## Run 1b — Sun Nov 29 2026, evening — testing our own lineup builder on fresh simulated slates
Question: are the numbers the tool shows honest, and do its choices hold up on simulated slates that were not used to
make them? Data: the real Week 12 DraftKings main slate and one Showdown slate with the app's Week 12 projections.
Every comparison below is measured on 4,000 fresh slates, averaged over 8-12 random seeds. No web research this run.

**1. The numbers were overstated.** A lineup chosen because it scored well on a set of simulated slates looks better
on that set than it is. Measured: top-slice rate overstated by 0.6-0.7 points (of about 3), cash rate by 0.2-0.5
points, ceiling by 0.1-1.9 points. *Adopted:* three separate sets of slates (build, choose, report).

**2. The assumed field was not believable.** It was 80 near-copies of the best-projection lineup: one player was in
100% of them and only 38 players were used. Real large contests top out around a quarter to a third (chalk is usually
defined as over 20%; an example week had the top player at 25.7%:
[NBC Sports](https://www.nbcsports.com/fantasy/football/news/week-4-dfs-draftkings-milly-maker-breakdown),
[SI](https://www.si.com/onsi/fantasy/dfs/highest-projected-ownership-players-on-draftkings-in-week-4), read through
search). *Adopted:* each field lineup now has its own opinion of every player (plus or minus 30%) and its own short
list (ignores a random 60% of players; 25% on a single game). Result: most popular player in 37% of field lineups,
105 players used. It also no longer copies your locks.
Effect on the picks: aggressive lineups stopped fading the app's own best plays to "beat" a clone field: projection
131 instead of 125 (best possible 132.8), ceiling 164 instead of 156.

**3. The overlap and exposure limits were not really being kept.** A "too weak, loosen it" rule fired in 10 of 10 runs
once the field was fixed. *Adopted:* after the first pick, extra candidates are built for each later spot under the
limits; limits are now kept in 10 of 10 runs. Honest cost of the limits (main slate, 3 aggressive + 2 balanced):

| Limits (shared / exposure of 5) | Any lineup in top slice | Any lineup cashes | Avg projection | Avg ceiling |
|---|---|---|---|---|
| 5 / 3 | 13.3% | 85.3% | 128.2 | 159.4 |
| 6 / 4 (new default) | 13.8% | 84.9% | 129.9 | 161.3 |
| 7 / 5 | 14.4% | 83.4% | 131.2 | 162.9 |

Single game: 4 of 6 shared with no exposure cap was best on both measures (15.8% / 87.6%), now the default there.

**4. The three goals differ much less than their names suggest (multi-game slate, five lineups of one kind):**

| Goal | Projection | Floor | Ceiling | 95th pct | Cash rate | Top slice | Any in top slice |
|---|---|---|---|---|---|---|---|
| Aggressive | 128.9 | 104.1 | 160.3 | 179.0 | 38.3% | 3.38% | 14.3% |
| Balanced | 130.3 | 105.6 | 161.7 | 180.3 | 40.0% | 3.33% | 13.9% |
| Highest ceilings | 130.3 | 105.1 | 161.9 | 180.9 | 40.0% | 3.45% | 13.4% |

On the single-game slate the aggressive goal does separate: top slice 3.65% vs 2.97% for balanced, any-in-top-slice
17.1% vs 14.1%, at a cost of 3.4 points of cash rate.
Reading: with no ownership data, the model's best tournament lineup is close to its best projection lineup with a
stack. Aggressive lineups do stack more (0.95 quarterback teammates vs 0.57; a bring-back in 78% vs 60%). The honest
conclusion is that **projection quality, not the goal setting, drives these lineups**, which points the rest of the
week at projections and at grading real weeks (agenda 2, 3, 8).

**5. Tried and dropped** (no gain on fresh slates): an aggressive rule based on overshoot above the field's 95th
percentile; four times as many choosing slates (main slate 14.2% vs 14.3%; single game 17.8% vs 17.1%, about 1.6
standard errors: not enough to pay for the extra wait); spreading exposure sit-outs evenly; a swap-search that climbs
toward a higher lineup ceiling (ceiling on fresh slates 161.4 vs 161.6 without it; it only overfitted).

**6. Bug found and fixed:** a locked player who is listed out was silently dropped from the simulation.

**Decision:** adopt items 1-3 and the new defaults; keep set-aware aggressive picking as harmless; drop the rest.
All of this is built and committed locally, not published. Limits of this run: one main slate and one single-game
slate, one week; everything is inside our own simulation, so it shows the tool is more honest and more consistent,
not that it wins more.

---

## Run 1c — Sun Nov 29 2026, night — projection upgrades and stack rules
No web research this run; all tests on our own data.

**A. Projections (walk-forward, DraftKings points, skill positions; 2023-2025 = 15,412 player-games, 2026 = 3,143).**
Share of the current model's squared error removed, with a 90% range from resampling games:

| Idea | 2023-2025 | 2026 (never fitted on) | Decision |
|---|---|---|---|
| One model of fantasy points instead of a stat line | -0.10% (-0.21 to +0.01) | +0.10% (-0.07 to +0.26) | drop |
| Average of the two | -0.02% | +0.06% | drop |
| Defense against the position (opponent-adjusted) | +0.10% (-0.00 to +0.20) | +0.11% (-0.11 to +0.35) | keep with the next one |
| Starting quarterback's efficiency, for his runners and receivers | -0.01% | +0.08% | drop |
| Game line multiplied by the player's own usage | +0.16% (+0.03 to +0.29) | +0.68% (+0.33 to +1.01) | **adopt** |
| Defense + quarterback + game-line terms together | +0.25% (+0.08 to +0.42) | +0.82% (+0.44 to +1.20) | **adopt (without the quarterback term)** |

Model `dfs-usage-v2` after refitting: correlation with DraftKings points 0.636 (2023-2025) and 0.640 (2026), up from
0.635 and 0.637; error removed against a player's own 10-game average 7.2% and 5.4% (from 7.0% and 4.7%); results above
the ceiling 15.0% and 15.9% (target 15%). The gains are real but small: this is fine-tuning, not a step change. This
week's projections moved by at most 1.2 points per player (correlation with the old ones 0.9985).

**B. Stack rules (main slate, five lineups, 12 seeds, 4,000 fresh slates; candidates built around the stack).**

| Rule | Aggressive: projection / top slice / any in top slice | Highest ceiling: projection / ceiling / any in top slice |
|---|---|---|
| None (builder decides: 0.85 teammates, bring-back in 67-77%) | 129.6 / 3.39% / 14.5% | 130.9 / 163.0 / 13.7% |
| QB + 1 | 129.5 / 3.41% / 14.6% | 130.5 / 162.9 / 13.9% |
| QB + 2 | 126.0 / 2.93% / 13.0% | 128.6 / 161.8 / 13.9% |
| QB + 1 and a bring-back | 129.1 / 3.40% / 14.4% | 130.4 / 162.9 / 14.3% |
| QB + 2 and a bring-back | 125.5 / 2.91% / 12.8% | 128.9 / 161.8 / 14.2% |

Reading: one teammate is free because the builder already does it; two teammates cost 2-4 projected points and do not
raise the top-end measures in our simulation. This disagrees with the published count of double stacks in top-10
Milly Maker lineups (run 1). The likely reason is the one named in run 1b: with no ownership data our simulation
cannot see the benefit of being different from the crowd. **Decision:** no default stack rule; the rule is offered as
an option with this caveat on the screen. Still open: test stacks on real past weeks once salaries are archived.

**Decision summary:** adopt projection v2 and the optional stack rule; drop the direct-points model and the
quarterback-efficiency term. Built and committed locally, not published.

---

## Run 2 — Sun Nov 29 2026, 7:45 PM ET — sportsbook prop lines as a projection
Sources read through search summaries only.

**Method, from the published write-ups.** A prop line is a point where Over and Under are about equally likely, not
an average; for a skewed stat the average sits above it (one worked example: a 3.5 line at even odds with an average
of 3.74). The usual recipe: remove the book's margin, pick a curve for the stat (skewed for yardage, counts for
catches), and find the average that reproduces the no-margin chance
([Betscope](https://betscope.substack.com/p/range-of-outcomes-vs-projections),
[Walrus Quant](https://walrusquant.github.io/rust-bet-tracker/blog/player-prop-simulation),
[Advanced Sports Analytics](https://advancedsportsanalytics.substack.com/p/getting-ready-for-nfl-props-and-sports)).
Claims that prop-based projections are the most accurate come from sellers of projections and are not measured in
anything found ([CBS Sports](https://www.cbssports.com/betting/news/fantasy-football-startsit-week-4-start-jones-over-baker-and-goff-vs-browns-bench-herbert-vs-giants),
[Action Network](https://www.actionnetwork.com/nfl/prop-projections)).

**What we have.** The prop-line archive went live today with Version 154: 373 main lines for five Week 12 games
(WAS-ARI, NE-LAC, SEA-SF, LV-CLE, CAR-TB), each with both prices and the sharp books' fair chance, at no extra feed
request. The early Sunday games were pulled before it was published, so they have none.

**What was built and measured** (`research/props_to_proj.py`): each line is turned into an average (yardage as a
gamma curve with the spread measured in our model, catches and passing TDs as counts, touchdowns from the fair
chance of scoring), and a player's fantasy points use the market's stats where a line exists and the app's own
number for the rest.

| 68 players with lines | App | Market-implied |
|---|---|---|
| Average DraftKings points | 8.99 | 9.23 |
| Catches (56 players) | 2.72 | 2.69 |
| Receiving yards (56) | 30.3 | 30.0 |
| Rushing yards (23) | 37.7 | 39.9 |
| Passing yards (8) | 207.2 | 206.8 |
| Passing TDs (8) | 1.19 | 1.29 |

Correlation between the two fantasy projections 0.964; typical gap 1.1 points. Biggest disagreements: market higher
on Jaxon Smith-Njigba (25.1 vs 20.0), Zach Charbonnet, Rhamondre Stevenson; lower on Rachaad White (5.3 vs 8.6),
Quentin Johnston, Tyler Allgeier.

**Reading.** The app's projections are, on average, in line with the market: no sign of a systematic bias in any stat.
Where they differ it is on individual players, which is exactly where one of the two is wrong, and only results can
say which. Results for these five games were not posted yet (the weekly stats had 22 teams, all from earlier games).

**Decision:** test more. Next run that finds these games' results grades app vs market vs a 50/50 blend (the script
already does it). One week is about 60 players: enough to catch a large difference, not a small one, so the real test
is the archive filling up every week from Week 13. Nothing adopted. No feed request was made.

---

## Build note — Sun Nov 29 2026, 9 PM ET — the weekly archive and the first real grade
Not a scheduled run: the owner asked to keep building.

**Why now.** DraftKings replaces its slates each week and the refresh replaces the projections, so by Tuesday nothing
of Week 12 would have been left to test against. Every lineup number so far came from simulated slates.

**What was built** (details in docs/DFS.md): `data/dfs_archive.json` keeps each slate's salaries as last seen before
lock and the projection each player carried into his game; after the games it gets what everyone scored. Saved lineups
show their real score; a "How the projections did" card shows the week. 14 new tests.

**Week 12, first grade** (11 of 16 games had stats posted; DraftKings scoring):

| | Players | Projected | Scored | Typical miss | Above ceiling | Below floor | Correlation |
|---|---|---|---|---|---|---|---|
| QB, RB, WR, TE | 198 | 8.8 | 8.5 | 5.0 | 12.6% | 13.1% | 0.69 |
| QB | 21 | 17.5 | 16.0 | 6.5 | 14% | 19% | 0.29 |
| RB | 53 | 9.0 | 10.1 | 5.5 | 15% | 8% | 0.78 |
| WR | 85 | 7.7 | 7.4 | 4.9 | 13% | 13% | 0.63 |
| TE | 39 | 6.1 | 4.6 | 3.9 | 8% | 18% | 0.45 |
| DST | 22 | 6.0 | 6.4 | 4.1 | 23% | 14% | 0.32 |
| K | 23 | 8.4 | 9.1 | 3.7 | 13% | 17% | 0.30 |

32 projected players did not play. Biggest misses: DeVonta Smith 46.0 (projected 14.7), Jahmyr Gibbs 51.2 (25.1),
Ja'Marr Chase 2.5 (19.7), Josh Allen 5.5 (20.9).

**How much weight this carries.** Little yet. All 11 games are marked late: their projections were first kept after
kickoff (the archive did not exist before), built from earlier games' stats but with Sunday night's injury statuses and
starters, so they are not a record of what the app showed beforehand. Sunday night's and Monday's games were kept
before kickoff and will be the first clean ones. One week of about 200 players cannot separate 13% from the 15%
target, and the position rows are too small to act on (the tight-end and quarterback rows are the ones to watch).
The overall numbers are in line with the test on past seasons (typical miss 4.6 to 4.8, correlation 0.64).

**Decision:** adopt the archive and grading (they are measurement, not a model change). Nothing in the projection or
lineup code changed. Next: grade the remaining games and the prop-line comparison as stats post, then replay the
lineup builder on the archived Week 12 slates and score the lineups with the real results (#3).

---

## Run 3 — Mon Nov 30 2026, 7:45 AM ET — Week 12 against real results
Sources read through search summaries only.

**How projections are usually judged.** Typical miss (MAE), RMSE and the signed average miss (bias), plus rank
correlation within a position, measured against a simple baseline such as a consensus or a plain average
([R-bloggers](https://www.r-bloggers.com/who-has-the-best-fantasy-football-projections-espn-cbs-nfl-com-or-fantasypros/),
[Datascope on ESPN's projections](https://www.github.com/datascopeanalytics/fantasy-football-projections),
[WPI project](https://digitalwpi.wpi.edu/downloads/th83m064r?locale=en)). FantasyLabs argues for asking instead
whether a model finds the players who beat expectation ([FantasyLabs](https://www.fantasylabs.com/?p=81566)). No
agreed "good" number exists. For scale, one writer puts a tournament-winning DraftKings score above 200 points
([Footballguys](https://www.footballguys.com/article/2026-draftkings-gpp-domination-week-07)); no source for typical
cash lines was found.

**1. Projections vs results** (15 of 16 games; DraftKings scoring; all but Sunday night's game were kept after
kickoff, see the build note above).

| | Players | Projected | Scored | Typical miss | Above ceiling | Below floor | Correlation |
|---|---|---|---|---|---|---|---|
| QB, RB, WR, TE | 275 | 8.3 | 8.1 | 4.75 | 12.4% | 10.9% | 0.69 |
| QB | 27 | 17.0 | 15.2 | 6.4 | 11% | 22% | 0.26 |
| RB | 73 | 8.7 | 9.9 | 5.3 | 16% | 5% | 0.75 |
| WR | 119 | 7.2 | 6.8 | 4.6 | 13% | 11% | 0.67 |
| TE | 56 | 6.1 | 4.9 | 3.6 | 7% | 13% | 0.61 |
| DST | 30 | 6.3 | 6.8 | 4.0 | 20% | 13% | 0.35 |
| K | 31 | 8.4 | 8.7 | 3.5 | 13% | 16% | 0.24 |

Overall this matches the test on past seasons (typical miss 4.6 to 4.8, correlation 0.64, about 15% above the ceiling
and 11-12% below the floor). The position gaps (quarterbacks 1.8 points high, running backs 1.2 low, tight ends 1.2
high) are each within about one and a half standard errors for one week, and over 2026 Weeks 1-11 the same model's
average miss by position was 0.3 points or less. Quarterbacks did not rank at all this week (Josh Allen 5.5, Joe
Milton 34.7); their correlation over the season is 0.41. Sunday night's game, the first kept before kickoff: 14
players, typical miss 3.5: too few to read.

**2. Against a simple benchmark.** 196 players from Sunday's slates, compared with the season average DraftKings
prints beside each player:

| | Typical miss | RMSE | Correlation |
|---|---|---|---|
| App projection | 4.46 | 6.16 | 0.66 |
| DraftKings season average | 4.65 | 6.54 | 0.61 |

The app removed 11% of the season average's squared error (the 90% interval of the gap stays above zero). Nearly all
of it is at quarterback (miss 5.5 vs 7.3: the app knows who starts); at running back, receiver and tight end the two
were level on miss, with the app slightly better at ranking backs and receivers.

**3. The lineup builder on the real slates** (`research/dfs_replay.js`: archived salaries and projections in, real
points out; two seeds; five lineups per goal).

| Real DraftKings points | Multi-game (4 slates) | Single game (10 slates) |
|---|---|---|
| Other lineups from the same projections (the assumed field), average | 109.4 | 78.9 |
| Our five, average: 3 aggressive + 2 balanced | 115.8 | 81.9 |
| Our five, average: highest ceilings | 118.4 | 82.7 |
| Our five, average: balanced | 120.5 | 82.6 |
| Our best of five (about the same for each goal) | 137 to 140 | 93 to 96 |
| The single highest-projection lineup | 124.6 | 82.2 |
| Best lineup possible in hindsight | 207.2 | 116.8 |

- Our lineups beat the average of the assumed field (59-67% of its lineups on multi-game slates, 55-58% on single
  games, ahead on 8 of 10 single games). That field is built to be noisier than our lineups, so this only confirms the
  projections carry through to lineups. It says nothing about real opponents.
- The three goals did not separate: balanced was highest on average and the aggressive mix did not have the higher
  best lineup. The four multi-game slates share games, so this is closer to one observation than four.
- Scale: the main slate's best possible lineup scored 248.5 and the best single lineup we built 159.6. Nothing built from projections alone
  came near a first-place score this week; the week's outliers (DeVonta Smith 46.0, Jahmyr Gibbs 51.2) decide that.

**4. Prop lines** (50 players in the four graded games that had lines): typical miss app 4.79, market 4.62, 50/50
blend 4.66; correlation 0.53, 0.57, 0.56. The blend's squared-error gain over the app has a 90% interval of 0.2 to
5.5: just clear of zero, on one week. Where the two disagreed by 3+ points (2 players) the market was closer both
times.

**Decision.** Adopt the weekly replay and grading as standing measurements. No change to the projection, the goals or
the limits: nothing here separates from one week's noise. Prop blend: test more. Not tested and still unknown: any
real contest result, real ownership.

---

## Run 4 — Mon Nov 30 2026, 1:45 PM ET — ownership
Sources read through search summaries only; DraftKings' own article could not be opened from here (host not allowed).

**What drives ownership.** Tool makers describe the same few inputs: salary, the point projection (so value per
dollar), and scarcity at the position ([4for4](https://www.4for4.com/2019/w1/dfs-projected-ownership-analysis-week-1)),
plus news close to lock ([FantasyLabs](https://www.fantasylabs.com/?p=117907)). Published projections feed back into
it: people play what the popular projections like ([FTN](https://ftnfantasy.com/?p=33590)). None of the pages found
gives weights, and none confirms game totals as an input.

**Free sources.** Projected ownership is mostly behind a paywall ([Stokastic](https://www.stokastic.com/nfl/nfl-ownership-projections),
[Fantasy Team Advice](https://fantasyteamadvice.com/nfl/dfs-ownership-projections) shows a few players free), and none
of those sites can be reached from the app's servers. No free bulk history of real ownership was found.

**Real ownership does exist, free, one contest at a time.** After a contest locks, any entrant can download its
standings from the contest page on a computer ("Export Lineups to CSV"; not in the phone app; available for about
10 days after the contest ends). It lists every entry's lineup and score and, for every player, the share of
lineups that used him and his points ([DraftKings help, mirrored](https://z3n-sq-gaming.zendesk.com/hc/en-us/articles/18427755136791-How-do-I-download-a-CSV-to-see-GameCenter-standings-for-a-contest-US)).
That one file gives real ownership, the real cash line and winning score, and the entrant's real finish.

**Tested on our data: the real Week 12 winner** (`research/dfs_winner_check.js`). DraftKings published its $2.5M
Millionaire winner at 217.65 points; a review gives the nine players, $50,000 spent and 129.1% combined ownership
([DraftKings](https://dknetwork.draftkings.com/2026/11/30/draftkings-nfl-millionaire-winning-lineup-breakdown-for-week-12/),
[Fantasy Footballers](https://www.thefantasyfootballers.com/dfs/nfl-dfs-slate-review-week-12/)).

| Player | Salary | App projection | App ceiling | Scored (our grading) | In our assumed field | In our 30 lineups |
|---|---|---|---|---|---|---|
| C.J. Stroud QB | $6,500 | 20.5 | 28.9 | 27.5 | 12% | 1 |
| Jonathan Taylor RB | $6,900 | 15.8 | 26.5 | 35.9 | 21% | 4 |
| Omarion Hampton RB | $5,600 | 11.5 | 20.1 | 22.9 | 13% | 0 |
| Zay Flowers WR | $7,200 | 14.0 | 23.9 | 25.0 | 12% | 0 |
| Nico Collins WR | $7,100 | 14.2 | 24.2 | 19.2 | 10% | 0 |
| Josh Cameron WR | $3,400 | 6.6 | 11.8 | 10.8 | 2% | 0 |
| T.J. Hockenson TE | $4,300 | 11.1 | 19.4 | 18.3 | 24% | 15 |
| Rhamondre Stevenson RB | $5,900 | 11.1 | 19.4 | 45.0 | 2% | 0 |
| Jets DST | $3,100 | 7.8 | 14.1 | 13.0 | 10% | 0 |
| **Lineup** | **$50,000** | **112.6** | | **217.64** | **107%** | |

- **Our grading agrees with DraftKings' own scoring:** 217.64 against the published 217.65 across nine players, and
  the salaries add to exactly the $50,000 reported. The scores on saved lineups can be trusted to that level.
- **The winner was not a high-projection lineup.** We projected it at 112.6 against about 131 for our best. It won
  because four of nine players beat their ceilings, one of them by 25 points. Every player finished at or above his
  projection. Our 30 lineups shared one player with it often (Hockenson) and were nowhere near the rest.
- **The assumed field is in the right range but too flat.** Its combined ownership of these nine was 107% against the
  real 129%. Its most-used player sat at 31%; it cannot put one player above about 40%, because each of its lineups
  leaves out a random 60% of players. Real chalk went much higher this season: one cheap back was 64.8% and 70.7%
  owned in Weeks 10 and 11 ([Fantasy Analyst](https://fantasyanalyst.substack.com/p/2026-fantasy-football-sunday-update-4b0)).

**Decision.** Adopt: build a reader for the contest standings file (queued for Thursday), keeping only ownership
percentages and score levels. Test more: the assumed field's flatness, once a real file is on hand. Drop: importing
projected ownership from a website (paywalled, and blocked from here). Nothing in the app changed in this run.

---

## Run 5 — Mon Nov 30 2026, 7:45 PM ET — how different should the lineups in a set be?
Sources read through search summaries only.

**The published method.** Hunter, Vielma and Zaman build entries one at a time: each is the best lineup whose score
has at least a minimum spread and is at most so correlated with the entries already built. Their goal is the chance
that at least one entry wins, and they show two strong but highly correlated entries can be worse than a slightly
weaker, less correlated pair ([arXiv 1604.01455](https://arxiv.org/abs/1604.01455v3)). Haugh and Singal trade mean
against variance with a similar greedy build ([slides](https://cfe.columbia.edu/sites/default/files/content/slides/How%20to%20Play%20Fantasy%20Sports%20Strategically%20(and%20Win).pdf)).
Commercial tools use simpler levers: a minimum number of different players between lineups and a cap on each
player's exposure ([Stokastic](https://www.stokastic.com/articles/dfs-strategy/dfs-diversification-strategy)). Our
builder uses those two levers, plus picking each aggressive lineup for what it adds to the set.

**Question.** Is "these two lineups' simulated scores may correlate at most X" a better rule than "they may share at
most 6 of 9 players and one player may be in at most 4 of 5"?

**Test.** A trial copy of the engine with the correlation cap added (nothing in the app changed). Real Week 12
DraftKings salaries, the v2 projections made before the games, five lineups, 12 seeds, every number on 4,000 slates
not used for building or choosing. "Top slice" = at least one of the five lands in the top 1% of the assumed field;
"cash" = at least one beats its cash line.

*Step 1, main slate, to find a threshold* (default limits: two lineups share 3.4 players and correlate 0.38):

| Rule (5 aggressive) | Top slice | vs default | Cash | Shared / correlation |
|---|---|---|---|---|
| Default limits (6 of 9, 4 of 5) | 14.46% | | 85.5% | 3.4 / 0.38 |
| No limits | 15.09% | +0.63 ± 0.11 | 84.9% | 4.5 / 0.49 |
| Correlation at most 0.35 | 12.69% | -1.77 ± 0.29 | 87.6% | 2.1 / 0.23 |
| Correlation at most 0.5 | 14.43% | -0.03 ± 0.26 | 87.3% | 3.4 / 0.37 |
| Correlation at most 0.65 | 15.19% | +0.73 ± 0.12 | 85.8% | 4.3 / 0.47 |
| Default limits + correlation at most 0.5 | 13.99% | -0.48 ± 0.24 | 86.6% | 2.9 / 0.34 |

Forcing lineups far apart costs a lot (the weaker lineups it lets in do not pay for themselves). The 3 + 2 plan gave
the same picture (0.65: +0.86 ± 0.13, cash level).

*Step 2, confirmation on slates the 0.65 was not chosen on* (three settings fixed beforehand; change against the
default, top slice / cash, in points):

| Slate | No limits | Correlation at most 0.65 |
|---|---|---|
| Early Only, 6 games (5 aggressive; 3 + 2) | +0.3 / -1.3; +0.2 / -2.0 | +0.6 / +0.3; +0.5 / -1.1 |
| Afternoon Only, 3 games | +1.8 / -1.2; +1.4 / -1.6 | +0.5 / +0.8; +1.4 / +0.8 |
| Sun-Mon, 10 games | +0.5 / -0.3; +0.4 / -0.3 | +0.8 / +0.1; +0.6 / +0.1 |
| Single game SEA @ SF | +0.2 / -1.7; +0.1 / -2.1 | **-2.7 / -9.6; -2.3 / -6.8** |
| Single game NO @ CIN | +0.1 / -1.0; +0.4 / -1.7 | **-2.5 / -2.2; -2.3 / -2.0** |
| Single game NE @ LAC | +0.3 / -1.7; +0.3 / -4.0 | +0.1 / -0.5; +0.7 / +2.8 |

- **Multi-game slates:** the correlation cap raised the top-slice rate in all 8 cells (main slate included) and left
  cash coverage where it was. Dropping the limits altogether also raised it, but always at a cost in cash coverage.
- **Single games:** the cap is wrong there. Lineups from one game correlate 0.5 to 0.8 whatever you do, so a 0.65 cap
  forces in clearly weaker lineups. The shared-player limit stays.
- **On real Week 12 results** the three settings cannot be told apart (best of five 137 to 145 points on multi-game
  slates under each): one week is far too little.

**Limits of this evidence.** Simulated slates against our own assumed field, all from one week's projections, and
three of the four multi-game slates share games. The gain is small (about 0.7 points on 14%). It is a better
internal trade-off, not a demonstrated gain in real contests.

**Decision.** Test more, then build Thursday if it holds: one more check on Week 13's main slate with Week 13
projections (a slate and projections this was never tuned on) and on sets of two to four lineups. Single games: drop.

---

## Run 6 — Tue Dec 1 2026, 7:45 AM ET — game-script builds (owner's item A)
Sources read through search summaries only.

**What is written about it.** Showdown guides start from the script: read the spread and total, decide how the game
goes, and let that pick the captain ([ESPN](https://www.espn.co.uk/ffl/story/_/id/47838975/draftkings-showdown-lineup-super-bowl-strategy),
[RotoWire](https://www.rotowire.com/football/article/dfs-nfl-showdown-slates-overview-strategy-65276),
[Fantasy Footballers](https://www.thefantasyfootballers.com/dfs/dfs-strategy-how-to-win-showdown-contests-fantasy-football/)).
The usual claims: a team that is ahead runs more; a team that is behind throws more but less efficiently
([RotoGrinders](https://rotogrinders.com/lessons/how-game-script-affects-the-running-game-809247),
[Sharp Football Analysis](https://www.sharpfootballanalysis.com/fantasy/what-we-can-learn-from-play-splits-for-2020/)).
None of the pages found measures fantasy points by script and role.

**Measured on our data** (`research/game_scripts.py`; every regular-season game 2021-2026, 3,076 team-games). The
script is read off the final score from each team's side: *controls* = won by 10+, *controlled* = lost by 10+,
*shootout* = closer than 10 with 51+ points, *low* = closer than 10 with 37 or fewer, *close* = the rest. Each
happens about a fifth of the time (22%, 22%, 19%, 18%, 19%). Lift = points scored / points the app projected:

| Role | Controls | Controlled | Shootout | Low | Close |
|---|---|---|---|---|---|
| QB1 | 1.10 | 0.78 | 1.31 | 0.77 | 0.98 |
| RB1 | 1.27 | 0.82 | 1.21 | 0.89 | 1.04 |
| RB2 | 1.16 | 0.82 | 1.05 | 0.83 | 0.89 |
| WR1 | 1.12 | 0.87 | 1.27 | 0.88 | 1.04 |
| WR2 | 1.03 | 0.88 | 1.21 | 0.83 | 1.01 |
| WR3 | 1.02 | 0.97 | 1.18 | 0.89 | 0.93 |
| TE1 | 1.06 | 0.99 | 1.21 | 0.87 | 1.05 |
| Defense | 1.63 | 0.33 | 0.73 | 1.15 | 0.93 |
| Kicker | 1.20 | 0.63 | 1.14 | 0.95 | 1.08 |

Each cell is 520 to 690 team-games; 2026 on its own gives the same picture.
- **The team in control lifts its running back and its defense most** (RB1 +27%, defense +63%; the defense beat its
  ceiling in 39% of those games).
- **The trailing team's passing game does not gain.** Its quarterback scored 22% under projection and its top
  receiver 13% under: more throws did not make up for a bad day. Only the third receiver and tight end held level.
- **A shootout lifts every offensive role on both teams** (quarterback +31%, beat his ceiling 34% of the time).
- **The game's top scorer** (the natural captain): when one side controls he comes from the winner 84% of the time,
  most often its RB1 (26%), QB1 (23%) or WR1 (17%); in a shootout the winner's QB1 (21%) and then either team.
- **What the line says beforehand:** a team favoured by 7+ controls half the time and is controlled 6%; favoured by
  3 to 6.5: 32% and 10%; a total of 48+ gives a shootout 31% of the time, under 42.5 only 12%.

**First test case, CAR @ TB (Carolina 38-20; Tampa Bay was favoured by 3.5, total 43.5).** From Carolina's side this
was "controls", which the line gave about a 10% chance. The winner the owner reported is the single best lineup that
could be built for the game (179.5): captain Hubbard (the controlling team's RB1), its quarterback, its defense, two
of its pass catchers and one Tampa Bay back. The app's projections kept before kickoff: its best aggressive lineup
also had Hubbard at captain and scored 141.6; the lineup built for "away controls" (Hubbard captain, Panthers,
Young, McMillan, the Carolina kicker, Otton) scored 137 to 148.

**Script sets on the 11 graded single games of Week 12** (`research/dfs_scripts_replay.js`; real points; two seeds).
Script set = one lineup built for each of the four scripts plus the app's best aggressive lineup; default set = the
app's usual five.

| | Default five | Script five |
|---|---|---|
| Best lineup, average over the games | 100.4 | 101.4 |
| Average lineup | 86.1 | 85.4 |
| Games where its best lineup was the higher | 3 | 8 |
| Best possible | 122.6 | 122.6 |

In the 10 games that ended in a named script, the lineup built for that script averaged 91.2 against 85.0 for an
average default lineup, and beat the default set's best in 4. So a lineup built for the right script is about 6
points better, and a set that covers the scripts was level with the default at the top.

**Also found.** The app's single-game solver is a quick search, not an exact one: handed the projections it missed
the true best lineup in 4 of 11 slates (by 0.5 to 0.9 points), and handed the real scores it missed in 2 of 11
(Carolina-Tampa Bay by 2.7). An exact search is cheap for one game.

**Limits.** The lifts describe what happened once the script was known; nobody knows the script beforehand. Eleven
games from one week cannot show that a spread set beats the default set (+1 point is noise). Most of those games'
projections were kept after kickoff.

**Decision.** Adopt the measured lifts as the basis for script builds and build the feature Thursday as the owner's
choice, each lineup labeled with its script and the lifts shown. Test more before saying a spread set is better than
the default: next run builds single-game lineups for several hundred past games (stand-in salaries) both ways.
Queue the exact single-game search.

---

## Run 7 — Tue Dec 1 2026, 1:45 PM ET — Showdown rules (owner's item B) and the larger test of script sets (item A)
Sources read through search summaries only.

**What is written about the rules.** Guides cover stacking and captain economics, and one suggests accepting a
little negative correlation to avoid duplicated lineups ([Fantasy Points](https://fantasypoints.com/nfl/articles/2024/how-to-play-showdown-daily-fantasy-football),
[RotoGrinders](https://rotogrinders.com/articles/nfl-dfs-showdown-strategy-tips-for-building-expert-showdown-lineups-3800741),
[Sports Illustrated](https://www.si.com/onsi/fantasy/dfs/fantasy-football-guide-building-perfect-draftkings-showdown-nfl-dfs-lineup)).
Nothing found tests "no defense against the captain quarterback" or "no two backs from one team" on results.

**Test bed** (`research/showdown_history.py`, `research/showdown_rules.js`). Every regular-season game 2021-2026
(1,538) as a single-game slate: the players the model would have projected (median 23 a game), the projection made
from earlier games, the real DraftKings points. Salaries are stand-ins: a straight line per position fitted to
DraftKings' real Week 12 single-game prices against our projection, plus noise of the size left over in that fit.
Every lineup is the true best under its objective (exact search), so the rule is tested, not a search that missed.
"Near-best" = reached 80% of the best lineup that was possible in that game.

**What the best possible lineup looked like.** Captain from the winning team 70% of the time; captain's role RB1 24%,
WR1 21%, QB1 20%, WR2 9%, TE1 8%. A quarterback captain with the other team's defense: 2.1% of games. Two backs from
one team: 15.8%.

| Rule | Cases | Real points with the rule | Near-best: without rule / with rule | Verdict |
|---|---|---|---|---|
| No defense beside the opposing quarterback at captain | 431 lineups | -1.40 ± 0.58 | 20.4% / 18.3% | does not pass |
| At most one running back per team | 979 lineups | +1.15 ± 0.40 | 20.7% / 23.3% | passes |
| Captain by ceiling instead of projection | 1,538 games | -1.31 ± 0.28 | 27.5% / 25.9% | does not pass |

- The defense rule costs a little on average and at the top. Even when that quarterback beat his ceiling, dropping
  the defense gained only +0.8 ± 1.8 (59 cases). The pairing is rare in best-possible lineups mostly because
  quarterback captains are (a fifth of games).
- Two backs from one team share the same carries: the one-back version scored more although it projected 1.3 lower.
- A captain picked on ceiling is the game's top scorer slightly more often (23% against 20%) but the lineup around
  him is worse.

**Script sets, the larger test (item A).** Five lineups: the projection's best plus one built for each script, against
five lineups built around the five best captains.

| | Captain set | Script set | Script set with the lifts dealt to roles at random |
|---|---|---|---|
| Best lineup of the five, real points | 97.9 | 101.3 | 100.0 |
| A lineup near-best | 46.6% | 58.4% | 54.2% |

- Script set minus captain set, best of five: **+3.41 ± 0.25**; 2026 alone (the model never saw it) +3.61 ± 0.74.
  Positive whatever happened in the game: home controls +5.5, away controls +4.3, low-scoring +2.9, close +2.3,
  shootout +1.2. Its average lineup is 1.3 lower: more spread, higher top.
- About two thirds of that gain is variety of any kind: the control with the lifts shuffled was only 1.22 ± 0.23
  behind the real script set. The script structure itself is worth about a point and four points of near-best rate.
- Inside a script lineup, picking the captain on script-adjusted projection was as good at the top as on ceiling
  (+3.32 against +3.41) and better on average, so the build uses projection.

**Also checked.** This morning's Tuesday refresh, the first with the DFS files in its instructions, worked: Week 13
projections (292 players) and three DraftKings slates were in the app by 8:44 AM ET, and Week 12 is fully graded.

**Limits.** Stand-in salaries, not DraftKings' real ones. The comparison set is "best lineup per captain", not the
app's own simulation-based builder, and the search is exact where the app's is not. No real opponents. The script
build must be re-tested with the app's builder on the archived real slates once it exists.

**Decision.** Item A: adopt, build Thursday. Item B: adopt "at most one running back per team" for single games (on by
default, can be turned off); do not adopt the defense rule or the ceiling captain as defaults; offer the defense
rule as a switch that is off unless the owner turns it on.

---

## Run 8 — Tue Dec 1 2026, 7:45 PM ET — the learning loop (owner's item C)
Sources read through search summaries only.

**What is written about learning from winners.** Reviewing results every week is standard advice
([4for4](https://4for4.com/node/117501), [NBC Sports' weekly winner breakdowns](https://www.nbcsports.com/fantasy/football/news/article-dfs-turnaround-dfs-turnaround-week-10)).
The warning that matters: looking only at winning lineups misleads, because a pattern common among winners may be
just as common among losers ([FantasyLabs](https://www.fantasylabs.com/?p=48009)), and one week is a tiny sample.
One two-season review found the standard stack in under 15% of both optimal and winning lineups.

**Question.** What must "several weeks agree" mean, so that the loop adopts changes that are really better and does
not chase noise?

**Test** (`research/learning_loop.py`, on the 1,538-game test bed of run 7, 102 weeks). Four settings whose true
value is known from the whole history: two good (script sets +3.4 points a game; one running back per team +1.2 a
lineup) and two bad (no defense beside the quarterback captain -1.4; captain by ceiling -1.3). The loop is replayed
week by week; the table shows how often each rule would have said "adopt" at any given week.

*When the app replays its settings on every single-game slate of the week (about 14 games):*

| Rule | Script sets (good, large) | One back per team (good, small) | Defense rule (bad) | Ceiling captain (bad) |
|---|---|---|---|---|
| Better in 3 of the last 4 weeks | 97% | 36% | **17%** | **7%** |
| Better in 4 of the last 4 weeks | 70% | 5% | 1% | 0% |
| Better in 5 of the last 6 weeks | 93% | 10% | 1% | 1% |
| Last 4 weeks pooled, likely range above zero | 83% | 18% | 5% | 0% |
| **5 of 6 weeks better and the 6-week range above zero** | **90%** | 4% | **0%** | **0%** |
| 6 of 8 weeks better and the 8-week range above zero | 96% | 4% | 0% | 0% |

*When only one contest a week is looked at:* no rule works. The good large change was adopted 0-36% of the time,
and the loosest rule adopted a bad one 10% of the time.

*When the setting is read off the winning lineup:* the best possible lineup has two backs from one team 15.8% of the
time, so "the winner had two backs in 2 of the last 4 contests" comes up about one week in eight, and would switch off
a rule that the history says helps.

- "A few weeks agree" in the loose sense (3 of 4) adopts bad ideas about one time in six. The strict rule (5 of 6
  weeks and the pooled range above zero) adopted the bad ones never and the large good one nine times in ten.
- A small real effect (about a point) cannot be seen in six weeks under any safe rule. Those have to come from the
  long history, as in runs 6 and 7.
- The loop has to judge settings on every archived slate of the week, not on one contest and not on what the winner
  looked like.

**First record: Mon Nov 30, CAR @ TB.** Carolina 38-20 ("away controls"; the line gave it about 10%). The winner
(Hubbard captain, Young, Coker, Panthers DST, Irving, Mitchell Evans) scored 179.5 by our grading and was the best
lineup possible. Ours, from projections kept before kickoff: usual five best 144.9 (81% of the winner), script five
best 150.1 (84%); the lineup built for "away controls" 148. Over the whole history our best of five averages 81% of
the best possible, so this was an ordinary week for the builder, not a failure. The winner kept to one back per team
and had no defense against a quarterback captain.

**Design to build Thursday.**
1. *Record:* on the DFS tab the owner picks a past slate and marks the winning lineup (captain first) and, if known,
   the contest and its size. Kept in the owner's private space; no rule or shared data changes.
2. *Compare (yardstick):* for each recorded winner: its score by our grading, the best possible, our lineups for that
   slate and the share of the winner's score they reached (81% is the long-run level), what happened in the game, and
   how the winner was built. Tallies are shown beside how often each pattern occurs anyway.
3. *Weekly replay (the trigger):* each week the settings are replayed on every archived slate with real results.
4. *Change:* a setting is proposed only when it was better in 5 of the last 6 weeks and the pooled range is above
   zero; the owner applies it. Nothing changes on its own.

**Decision.** Adopt this design. Open for Thursday: where the weekly replay runs (in the page on request, or in
the refresh), since it needs the archive file the page does not load today.

---

## Run 9 — Wed Dec 2 2026, 7:45 AM ET — small sets, and the Week 13 check of the score-correlation cap
Sources read through search summaries only. The owner's items A, B and C are decided, so this run took agenda item 9
and the check that run 5 left open.

**What is written about small sets.**
- In single-entry and 3-max contests every entrant is limited, so ownership crowds onto fewer players, and one
  popular high-projection lineup "is your entire tournament" instead of one hedge among 150
  ([Stokastic](https://www.stokastic.com/articles/nfl-dfs/single-entry-gpp-strategy-nfl),
  [FantasyPros](https://www.fantasypros.com/2017/02/single-vs-multi-entry-dfs-strategy/)).
- With a handful of lineups the usual advice is a core of players kept across lineups with the other spots changed,
  and never the same lineup twice
  ([FantasyPros](https://www.fantasypros.com/2020/06/should-you-enter-identical-lineups-in-a-multi-lineup-contest-fantasy-basketball),
  [RotoWire](https://www.rotowire.com/football/article/dfs-strategy-lineup-value-stacking-diversification-96335)).
  No source gave a number for how many players to share.
- The academic version: your own entries compete with one another, so each new entry should be the one that adds most
  to the set ([Haugh and Singal](https://papers.ssrn.com/abstract=3393127)); or cap each new entry's correlation with
  the ones already built ([Hunter, Vielma and Zaman](https://arxiv.org/pdf/1604.01455)). Our builder already picks
  each lineup by what it adds to the set (live since Version 163).

**Questions.** (1) Does the 0.65 score-correlation cap from run 5 hold up on Week 13's slates, which it was not chosen
on? (2) Does anything change for sets of 2, 3 or 4 lineups? (3) With one lineup, which should it be?

**Tests** (`research/experiments/small_sets.js`, `which_limit.js`, `single_entry.js`; 12 seeds each; every number is
judged on simulated slates not used to build or choose the lineups; "top" is the chance that at least one lineup lands
in the top 1% of the app's assumed field; "cash" the chance that at least one is paid).

*1. Week 13, five lineups, three settings fixed in advance (change against the default limits):*

| Slate | Plan | Default: top / cash | No limits: top, cash | Correlation cap 0.65: top, cash |
|---|---|---|---|---|
| Main (11 games) | 5 aggressive | 13.60% / 83.0% | +0.02 ± 0.09, -0.0 | **+0.15 ± 0.20**, +0.3 |
| Main (11 games) | 3 aggressive + 2 balanced | 13.28% / 82.5% | -0.13 ± 0.25, -1.5 | **+0.05 ± 0.26**, -0.7 |
| Thu-Mon (14 games) | 5 aggressive | 15.33% / 84.4% | +0.49 ± 0.19, -0.5 | **+0.44 ± 0.17**, +0.3 |
| Thu-Mon (14 games) | 3 aggressive + 2 balanced | 15.48% / 84.5% | +0.25 ± 0.17, -2.1 | **+0.17 ± 0.16**, -0.4 |

- The cap was ahead in 4 of 4 and clearly ahead in 1. The gain is smaller than in Week 12 (+0.5 to +1.4). On the main
  slate, the one named in advance, there was no measurable difference.
- Over all 12 cells so far (Week 12 and 13) it was ahead in 12, by 0.57 points on average, with cash level on average (+0.1, from -1.1 to +0.8).
  Over the 10 cells it was not chosen on: 10 of 10, +0.53.
- Why it helps at all: at five lineups one default limit binds, "no player in all five lineups". Lifting only that
  limit gave 15.91% top / 83.8% cash on Thu-Mon; lifting only the shared-player limit changed nothing (15.24% / 84.4%).
  Removing the exposure rule raises the top chance and costs cash coverage; the cap gets most of the first without
  the second.

*2. Sets of 2, 3 and 4 lineups* (the cap's change in "top"):

| Slate | 2 lineups | 3 lineups | 4 lineups |
|---|---|---|---|
| Week 13 Main (11 games) | 0.00 | +0.08 ± 0.08 | +0.09 ± 0.08 |
| Week 13 Thu-Mon (14 games) | 0.00 | -0.31 ± 0.18 | -0.13 ± 0.11 |
| Week 12 Main (9 games) | | +0.17 ± 0.18 | |
| Week 12 Early Only (6 games) | | +0.11 ± 0.07 | |
| Week 12 Sun-Mon (11 games) | | +0.02 ± 0.11 | |
| Week 12 Afternoon Only (3 games) | | **-1.08 ± 0.24** | |

- With 2 to 4 lineups the default limits never bind (the app's exposure rule only exists at five), so "no limits" and
  the default built the same lineups in every run. The cap then has nothing to replace: it did nothing on large slates
  and cost a point on the 3-game slate.
- How much each lineup adds (Week 13, default; Main / Thu-Mon): one lineup 3.4% / 4.7%; two 6.3% / 7.9%; three 9.0% /
  11.0%; four 11.3% / 13.7%; five 13.6% / 15.3%. Each added lineup is worth nearly as much as the one before, and five
  reach 83 to 84% of the plain sum of their separate chances. These are chances against the app's assumed field,
  which run 4 showed is more spread out than a real one. They are not chances in a real contest.
- Mixing styles (3 aggressive + 2 balanced against 5 aggressive) made no reliable difference to top or cash.

*3. One lineup: the builder's tournament pick against the highest-projection lineup* (chance of the top 1%):

| Slate | Tournament pick | Highest projection | Difference | "Balanced" pick, difference |
|---|---|---|---|---|
| Week 13 Main | 3.39% | 3.68% | -0.29 ± 0.13 | -0.46 ± 0.17 |
| Week 13 Thu-Mon | 4.69% | 4.60% | +0.09 ± 0.14 | -0.55 ± 0.20 |
| Week 12 Main | 4.24% | 4.17% | +0.07 ± 0.16 | +0.02 ± 0.15 |
| Week 12 Early Only | 4.07% | 3.94% | +0.13 ± 0.13 | +0.22 ± 0.12 |
| Week 12 Sun-Mon | 3.57% | 3.68% | -0.11 ± 0.14 | +0.35 ± 0.10 |
| Week 12 Afternoon Only | 8.43% | 8.55% | -0.13 ± 0.14 | -0.68 ± 0.29 |

- No difference (average -0.04). For a single entry the highest-projection lineup is as good as anything the builder
  finds. The published warning about single-entry contests is that this lineup is also the most copied; the app cannot
  see that without real ownership (run 4), so it cannot test it.

*4. Real Week 12 points* (same lineups, graded): for five lineups the cap's best lineup scored +0.7 real points on
average over 8 cells, each within ± 2 to 6. One week cannot show a half-point difference in chance. No evidence either
way.

**By-product for item 12.** On the Week 12 afternoon slate the builder used Emanuel Wilson (Seattle running back,
projected 10.4) in 10 of 15 lineups and he recorded no statistics. The app also projected Drew Lock as Seattle's
quarterback at 15.2; Sam Darnold played (17.0 points) and had no projection. Wrong starters cost more than any setting
tested here.

**Decision.**
- Score-correlation cap: build Thursday for **sets of five on multi-game slates only**, in place of "no player in all
  five". It is a small gain (about half a point of chance, 12 of 12 cells), seen only on simulated slates. Sets of 2 to
  4 and single games stay as they are.
- One lineup: no change.
- Next: item 12 (quarterbacks and injuries), starting from the Seattle miss.

---

## Run 10 — Wed Dec 2 2026, 1:45 PM ET — quarterbacks and injuries (item 12)
Sources read through search summaries only.

**What is written.**
- Final injury report: Questionable players played 70.7% of the time and Doubtful players 6.9% in one count
  ([Footballguys 2025](https://www.footballguys.com/article/2025-chance-to-play-questionable-vs-doubtful)), 71% and
  5.9% in the one before
  ([Footballguys 2024](https://www.footballguys.com/article/2024-injury-index-chance-to-play-questionable-vs-doubtful)).
  Older studies (2008-2009, before "probable" was dropped) gave about 50%
  ([TeamRankings](https://www.teamrankings.com/blog/nfl/nfl-injury-analysis-how-often-do-hurt-players-actually-play-1-of-4)).
- Teams name their inactive players about 90 minutes before kickoff
  ([ESPN](https://africa.espn.com/fantasy/football/story/_/page/FFSundayInactives-46881279/nfl-fantasy-football-espn-injured-inactives-watchlist-week-10-2025-november-9)).
  No free feed of inactives reaches the app before the game.

**Questions.** How often is the expected starter wrong? How often does a player the builder would use not play, and
how much of that do the free reports say in advance? What does the app do with those reports today?

**Tests** (`research/starters_noshows.py`; 2021-2026 regular seasons; nflverse weekly statistics, final injury reports
and weekly rosters; results in `research/starters_noshows_results.json`).

*1. Quarterbacks* (2,880 team games; each team's first game of a season left out). "Main passer" is the quarterback who
threw most of the team's passes.

| Way of naming him in advance | Wrong | Teams a week |
|---|---|---|
| Whoever threw the most passes last game (the app's last resort) | 11.9% | 3.8 of 32 |
| The same, skipping anyone listed Out or Doubtful or off the active list | 9.8% | 3.1 of 32 |
| DraftKings' dearest quarterback, Week 12 only (24 teams, file of Sunday 12:37 PM ET) | 0 of 24 | |
| On those 24 teams: last game 4 wrong; with reports 1 wrong (Seattle) | | |

- The free reports explain less than half of quarterback changes: of the 342 misses, the old starter was listed Out or
  Doubtful in 21%, was off the active list in 9%, Questionable in 13%, and had nothing against his name in 58%.
- Of the misses left, 41% were a starter coming back and 59% a new starter. Neither shows in a report. Prices do show
  it, but there is no free salary history, so the DraftKings rule has one week of evidence.

*2. Running backs, receivers and tight ends the builder would use* (averaged 8+ PPR points over four games and played
the team's last game; 10,104 player-weeks). 7.3% did not play the next game.

| That week's report or roster | Share of players | Played | Points against his four-game average | Share of all who sat |
|---|---|---|---|---|
| Listed Out or Doubtful | 3.3% | 0.3% | 0% | 45% |
| Off the active list (reserve, practice squad, released) | 1.4% | 0% | 0% | 19% |
| Listed Questionable | 6.4% | 76.6% | 63% (81% when he played) | 21% |
| No flag | 88.9% | 98.8% | 90% (91% when he played) | 15% |

- 85% of the players who sat carried a flag beforehand. A usable player with no flag sits about 1.2 times a week
  across the league. Questionable quarterbacks played 53% of the time (85 cases).

*3. A discount for Questionable players* (running backs, receivers, tight ends). Fitted on 2021-2024 (503
player-weeks): 0.69 of what the same average predicts for a player with no flag. Checked on 2025-2026 (146
player-weeks): squared error down 15.6% (90% range 5.9% to 25.9%); they scored 72% of the no-flag level and 75%
played. By season 0.70, 0.69, 0.72, 0.77, 0.81, 0.58.

*4. After missed games.*
- Back with no flag after missing 1, 2, or 3+ of the team's games (208, 68, 78 player-weeks): 91%, 85%, 90% played
  and they scored 78%, 72%, 77% of their average, against 90% for players who had not missed. Small samples.
- Listed Out the week before and still on the team (408): 41% played the next game, at 32% of their usual points.
  When the new report came: Out or Doubtful again (202) 0% played; Questionable (105) 63%; no flag (101) 99%.

*5. What the app did in Week 12* (projections on hand, 332 players). Twenty players projected for 5+ points recorded
nothing: 199 of 2,621 projected points (7.6%).
- 11 were listed Out in the app's own data and still had a full projection (Kenneth Walker III 20.5, Parker
  Washington 16.5, Bhayshul Tuten 15.4). The page takes a player out of the pool only when the salary file marks him
  out; the app's own report only adds a note. DraftKings had marked 10 of the 11 by Sunday 12:37 PM ET; the eleventh
  played Thursday and was not in that file.
- 4 were Questionable and all four sat (Tee Higgins, Brock Bowers, Denzel Boston, Josh Jacobs).
- 5 had no flag: Drew Lock (see the correction below), Emanuel Wilson (had not played since Week 7; his Week 2-7
  workload was still projected in full), Ryan Flournoy, Darnell Washington, Efton Chism III.

*6. What the app has this week* (Tuesday Dec 1 refresh).
- Ten players are projected for 3+ points while the app's data says Out, and the salary file marks none of them out
  (nine show Q on DraftKings, Kenneth Walker III shows nothing: 19.2 points, and Kansas City plays Thursday). That
  "Out" is last week's: the refresh uses the newest report week it has, and on a Tuesday that is the week before.
  Walker practiced in full this week.
- San Francisco and the Chargers: the app projects Mac Jones and DJ Uiagalelei because last week's report listed
  Brock Purdy and Justin Herbert Out. DraftKings prices Purdy ($6,900) and Herbert ($5,200) as the starters, both
  tagged Q. The file names "DraftKings salaries" as the source for both teams, which is not what happened. With a
  DraftKings file loaded the page withdraws Jones and Uiagalelei and warns, so neither can be used by mistake.
- Timing: from Friday's refresh the new week's rows replace last week's, but game statuses for Sunday's teams are
  published Friday afternoon, after the 8:40 AM refresh. The next full refresh is Sunday about 10 AM ET. **A lineup
  built on Saturday sees no Out or Questionable tags from the injury report, only DraftKings' own tags as of Friday
  morning.**

**Correction to run 9.** The Seattle quarterback miss was in the copy of Week 12 that was graded, and that copy was
made after the game (the archive began Nov 30; the game is flagged "late"). By then DraftKings no longer listed
Seattle's slate, so the starter fell back to "most passes last game" (Drew Lock). With the DraftKings file of Sunday
12:37 PM ET the app's own rule names Sam Darnold ($5,500 against Lock's $5,000). The page's second check did not
catch it either: it withdraws a quarterback only when a teammate costs 12% more, and the gap was 10%. Emanuel Wilson
stands as reported.

**Decision.**
- Build Thursday: this week's Out and Doubtful leave the pool whatever the salary file says; Questionable counts at
  70% with a label and a switch; each status says which week's report it is from; the page withdraws a quarterback
  whenever DraftKings prices a teammate higher; a flag for players who have missed recent games; the source label
  for quarterbacks made truthful.
- Test more: a number for "out last week, no new report yet" and for players back from missed games.
- Owner's decision: one full refresh on Saturday morning, so Friday's final report is in before weekend lineups.
- Next: item 6 (stacking rules on real past weeks).

---

## Run 11 — Wed Dec 2 2026, 7:45 PM ET — stacks on real past weeks (item 6), and whether simulated ceilings hold for stacks (item 15)
Sources read through search summaries only.

**What is written.**
- In the top 10 lineups of three seasons of low-stakes Milly Makers (452 lineups), 6.4% had no teammate with the
  quarterback against 17.4% of all entries; 41.2% had two teammates against 28.9%; one teammate was level (49.1% and
  49.0%); 36.3% used one player from the opposing team against 31%
  ([Establish The Run](https://establishtherun.com/levitan-winning-draftkings-milly-maker-trends/)). A second count:
  bring-backs in 46.0% of top-100 lineups against 35.3% of the field
  ([Establish The Run](https://establishtherun.com/when-is-a-chalk-bring-back-worth-it/)).
- Among 2024's weekly Milly Maker winners the most common shape (27.8%) was a quarterback with one pass catcher and
  no bring-back ([Sports Illustrated](https://www.si.com/onsi/fantasy/dfs/draftkings-millionaire-maker-winning-dfs-stacks-lessons-past-champions)).
- Quarterback and top receiver is the strongest pairing, 0.13 above the next receiver, on 2013-2017 DraftKings scores
  ([4for4](https://www.4for4.com/fantasy-football/2018/preseason/definitive-guide-stacking-draftkings)).
- These counts do not hold projection or salary equal, so they cannot say what a stack is worth against what it costs.
- Free salary history (item 8): RotoGuru is the archive other projects scrape
  ([nfldfs](https://github.com/Brian-Doucet/nfldfs)), and two of them say it has no DraftKings salaries after 2021
  ([one](https://github.com/drburke-droid/NFL/pull/179), [another](https://github.com/art3kr/ff_dfs_site)). Its site
  is not on this environment's allowed list, so this was not checked directly. The test below needs no salaries.

**Questions.** (1) Does the simulation tie teammates together the way real games do? (2) Is the simulated ceiling
right for a stack's combined score? (3) At equal projection, how much more often does a stacked lineup reach the top
of a real week, and what is that worth in points? (4) What does a stack rule cost in projection with real salaries?
(5) Should the builder stack by rule?

**Method** (`research/stacks_real.py`; results in `research/stacks_real_results.json`). Regular seasons 2021-2026,
32,266 player-games, 102 weeks, DraftKings scoring. Each season is projected by a model fitted on the other five; its
outcome curves and tie numbers also come from the other five. The simulation is the app's own method: each player's
score is drawn from his curve, and players in one game are tied by one number per pair of roles. Ranges are 90%, from
redrawing whole weeks.

*1. Pairs* (usable players: projected 8+ for backs and wide receivers, 5+ for tight ends). "Both big" = both above
their own 85th percentile; 2.25% if unrelated.

| Pair | Pairs | Tie in today's table | Real tie | Both big: real | Both big: simulation |
|---|---|---|---|---|---|
| Quarterback and his top wide receiver | 2,840 | 0.37 | 0.38 (0.35 to 0.40) | 5.28% (4.53 to 5.96) | 4.67% |
| Quarterback and another of his wide receivers | 2,494 | 0.23 | **0.33 (0.31 to 0.36)** | **4.85% (4.14 to 5.61)** | 3.66% |
| Quarterback and his tight end | 2,878 | 0.19 | **0.25 (0.22 to 0.28)** | **4.55% (3.88 to 5.37)** | 3.38% |
| Quarterback and his running back | 3,708 | 0.04 | 0.06 | 2.54% | 2.49% |
| Two wide receivers on one team | 2,559 | 0.00 | 0.01 | 1.88% | 2.24% |
| The two quarterbacks | 1,439 | 0.23 | 0.23 | 3.61% | 3.65% |
| Quarterback and the other team's top receiver | 2,831 | 0.09 | 0.09 | 2.47% | 2.77% |
| Quarterback and the defense he faces | 2,975 | -0.39 | -0.39 | 0.74% | 0.59% |

- The table has one number for every wide receiver after the first, and one for every tight end. By rank on the team
  the real ties with the quarterback are: top receiver 0.37, **second receiver 0.32** (0.30 to 0.35), third and later
  0.18, **first tight end 0.25**, later tight ends 0.12. Today's numbers (0.23 and 0.19) sit between the players a
  lineup uses and the ones it never does.
- The simulation applies its table in full. On the Week 12 and 13 pools no game's ties had to be weakened (0 of 26
  games; `research/experiments/tie_weakening.js`).

*2. A stack's combined score against its simulated floor and ceiling* (2,887 team-games; target 15% above the
ceiling, 5% above the 95th percentile):

| Group | Above ceiling | Above 95th | If the players were drawn untied | Swing: real / simulated |
|---|---|---|---|---|
| Quarterback + top pass catcher | 15.5% (14.2 to 16.7) | 4.7% | 17.7% / 7.3% | 14.0 / 14.1 |
| Quarterback + two pass catchers | 15.5% (14.3 to 16.6) | 5.0% | 18.5% / 7.8% | 17.4 / 16.9 |
| Quarterback + one + the other team's top pass catcher | 15.2% | 5.1% | 18.0% / 7.1% | 17.3 / 17.6 |
| Quarterback + two + the other team's top pass catcher | 15.4% | 5.0% | 18.7% / 8.0% | 20.5 / 20.0 |
| Running back + his own defense | 16.7% (15.6 to 17.6) | 5.3% | 16.8% / 5.4% | 10.3 / 10.4 |
| The same four roles from four different games | 15.1% | 4.9% | 15.1% / 4.6% | 16.8 / 17.4 |

- The simulated ceilings for stacks hold on real games. Without the ties they would not (18% and 8%).

*3. The same lineup with and without the stack* (101 weeks of Sunday-afternoon games, 3,000 lineups a week). Each
lineup is built in six versions that differ only in the stack: every stacked player is swapped for a player of the
same position and projection (within 0.75) from another game. All six project 125.3 points on average. "Worth" is how
many points must be added to the unstacked lineup's score to give it the same chance.

| Version | Top 10% | Top 1% of the week's lineups | Top 0.1% | Worth at the top 1%, real | Worth in the simulation |
|---|---|---|---|---|---|
| No stack | 8.87% | 0.75% | 0.067% | | |
| QB + 1 pass catcher | 9.68% | 0.93% | 0.092% | **+1.9 (1.3 to 2.4)** | +1.3 |
| QB + 2 | 10.58% | 1.19% | 0.127% | **+4.2 (3.1 to 5.3)** | +2.6 |
| QB + 1 and a bring-back | 10.29% | 1.02% | 0.101% | **+2.7 (1.9 to 3.7)** | +1.6 |
| QB + 2 and a bring-back | 11.40% | 1.32% | 0.141% | **+5.1 (3.9 to 6.5)** | +3.0 |
| Bring-back only | 9.23% | 0.81% | 0.074% | +0.7 (0.1 to 1.4) | +0.1 |

- On real results a stacked lineup reached the top 1% about 25% more often with one teammate and 60% more often with
  two. One teammate beat no stack in 6 of 6 seasons, and two beat one in 5 of 6.
- The stacked versions also averaged 0.1 to 0.4 more real points (each range includes zero), so up to that much of
  the worth may not come from the ties.
- **The simulation credits a stack with about 60% of its real worth.** Real minus simulated at the top 1%: QB + 1
  +0.7 (0.1 to 1.2), QB + 2 +1.6 (0.5 to 2.7), QB + 1 and a bring-back +1.1 (0.3 to 2.1), QB + 2 and a bring-back
  +2.2 (1.0 to 3.6).
- "Top 1%" here is the top of these matched lineups in one week. It is not a place in a real contest: no salaries, no
  real field.

*4. Why the simulation is short, and two corrections tested on the same left-out seasons.*
- A finer table of ties (second receiver and first tight end get their own numbers): simulated worth of QB + 2 rises
  from 2.6 to 2.8, and both-big for a quarterback and a second usable receiver from 3.66% to 4.12% (real 4.85%).
- Top players' curves. Beyond the table's last range a curve is stretched in proportion to the projection, and real
  spread grows more slowly. For the 3,585 highest-projected player-games (QB 20+, RB 14+, WR 16+, TE 11+):

| Curve rule | Above ceiling | Above 95th | Simulated spread against real |
|---|---|---|---|
| Today: 7 ranges, stretched in proportion | 13.6% | 3.7% | 9% too wide |
| 10 ranges, in proportion | 14.3% | 4.0% | 6% |
| 7 ranges, upper half widens with the square root | 14.2% | 4.1% | 6% |
| **10 ranges, upper half widens with the square root** | **14.8%** | **4.3%** | **4%** |
| 7 ranges, upper half does not widen | 15.0% | 4.7% | 4% (wide receivers over-corrected: 16.5%) |

  For every other player the shares above the ceiling and above the 95th percentile are the same under all of them
  (15.3% and 5.2%). Because lineups are made of top players, a
  lineup's total swings 26.6 points around its projection in today's simulation against 24.7 in real weeks (24.2 to
  25.4); with both corrections 25.5.
- With both corrections the simulated worth of a stack hardly moves (QB + 1 +1.4, QB + 2 +2.7, QB + 2 and a bring-back
  +3.3). A double stack is still worth 1.5 points more on real results (0.4 to 2.6). The pairs table shows where the
  rest is: a quarterback and his receiver both have big games more often than one tie number gives, even when the tie
  is right (5.28% against 4.67%). A touchdown pass scores for both at once. Modelling that is a larger change and is
  not tested here.

*5. What a stack rule costs with real salaries* (`research/experiments/stack_cost.js`; the app's builder, five
tournament lineups, 8 seeds; change in the set's average projection against "builder decides"):

| Slate | QB + 1 | QB + 2 | QB + 1 and a bring-back | QB + 2 and a bring-back | Builder's own mix, of 5: one teammate or more / two or more / bring-back |
|---|---|---|---|---|---|
| Week 12 Main (9 games) | -0.4 | -3.7 | -0.4 | -3.8 | 4.0 / 0.6 / 3.1 |
| Week 12 Early Only (6) | -0.6 | -2.4 | -1.3 | -2.5 | 4.4 / 0.4 / 2.9 |
| Week 13 Main (11) | -1.0 | -3.6 | -1.4 | -4.0 | 2.3 / 0.5 / 3.8 |
| Week 13 Thu-Mon (14) | -0.7 | -1.1 | -1.8 | -5.0 | 3.6 / 2.4 / 2.0 |

- Chance that at least one of the five lands in the top 1% of the assumed field, rule against no rule, simulated.
  Today's simulation: QB + 1 -0.7, +0.6, -0.1, -0.3; QB + 2 -1.9, -0.3, -0.7, -0.8. With both corrections
  (`stack_rules_corrected.js`): QB + 1 +0.8, -0.3, -0.5, +0.1; QB + 2 -0.6, -0.4, +0.1, -0.6; the two rules with a
  bring-back 0.0 to -2.7. Each is ± 0.3 to 1.2. No rule beat "builder decides" in either.
- The same question with the real worth from part 3 in place of the simulation's (arithmetic on measured numbers, not
  a test; bring-backs left out): average worth of the stacks a rule adds, minus the projection it costs. QB + 1:
  +0.1, 0.0, +0.5, -0.3. QB + 2: -1.3, 0.0, -0.5, +0.6. **A forced stack costs about what it is worth.**
- Building with the finer table instead of today's kind (`stack_table_trial.js`, both judged with the finer table):
  -0.3, -0.4, -0.4, -0.7 points of top-1% chance, each ± 0.5 to 1.0. No gain.

**Decision.**
- Stack rule: **no default.** "Builder decides" stays and the rule stays an option. Real results say stacks are worth
  more than the simulation credits, and also that forcing them costs about that much.
- Build Thursday, after the owner's items, as accuracy fixes with no lineup gain claimed: the finer table of ties, and
  the top-player curve rule (shown ceilings for top players and lineups come down a little). Compare the builder's
  sets before and after on fresh slates before Friday's freeze.
- Build Thursday: show the measured stack numbers beside the stack option.
- Test more, after the weekend: shared big games in the simulation.
- Items 6, 8 and 15 are closed. Left on the agenda: 7 (assumed field), 10 and 11 (Showdown extras, defenses and
  kickers), 13 (late swap). From Thursday the runs build what is queued, the owner's items first; those four topics
  are taken only if time remains, and are otherwise listed as not done in Saturday's summary.

---

## Run 12 — Thu Dec 3 2026, 7:45 AM ET — build day, part 1: game-script builds (item A) and the single-game rules (item B)
No new topic and no web research: this run builds what passed its tests. The live app was checked first: still the
version published last night, so there was nothing from the owner's other chat to bring in.

**Built (local only; nothing pushed or published).**
- **Single-game rules** (`artifact/dfs.js`, the single-game solver and the builder). *At most one running back from
  each team* is on for single-game slates unless switched off. *No defense when the captain is the other team's
  quarterback* is a switch that is off unless turned on. Locked players are never dropped for either rule (two locked
  backs from one team stay, with a warning). The assumed field of other people's lineups is not held to them. Both
  switches are on the DFS tab for single-game slates, each with its measured number, and apply in all three build modes.
- **Game scripts** (a third choice under "How to build", beside "Builder decides" and "I'll set goal and risk").
  The owner picks how a game goes: home team controls, away team controls, shootout, low-scoring, or *spread the
  lineups across the scripts* (the default). Projections in that game are multiplied by run 6's measured lift for each
  role, and floors and ceilings follow.
  - Spread: lineup 1 is the builder's best with no script; each other lineup is the highest-projected lineup if one
    script happens, labeled with it. With fewer than five lineups the most likely scripts come first, ranked by how
    often each happened in past games with a similar line (run 6's table; fixed order when the app has no line).
  - One script: every lineup is built for it by the usual builder and labeled.
  - Every floor, ceiling and finish rate is measured the ordinary way, on fresh simulated slates from the unadjusted
    projections against one assumed field, so script lineups and ordinary ones can be compared. Each script lineup also
    shows what it projects if its script happens. The label is kept when a lineup is saved.
  - The page shows the lift table, how often each script happened with a line like this game's, and what was and
    was not tested. On slates with several games the owner picks the game; spreading there is marked untested.

**Re-test with the app's own builder on real slates** (`research/experiments/script_sets_app.js`; Week 12's 11
graded single-game slates, real DraftKings salaries and points, 4 seeds; ± is a 90% range over slates).

| Set of five | Best lineup | Average lineup | A lineup within 80% of the best possible |
|---|---|---|---|
| Before today (3 aggressive + 2 balanced, no rule) | 99.7 | 86.1 | 55% |
| Today's default (one back per team) | 100.8 | 86.2 | 64% |
| With the defense rule as well | 98.9 | 86.2 | 57% |
| Script set (builder's best + one per script) | 99.5 | 87.6 | 59% |

- One back per team: best of five +1.08 ± 1.15, average lineup level. Same direction and size as run 7's test on
  979 lineups (+1.15 ± 0.40); eleven slates alone cannot separate it from zero. 29 of 220 lineups built the old way
  had two backs from one team.
- The defense rule: best of five -1.90 ± 1.01. Agrees with run 7 (it does not pass); it stays off by default.
- Script set against today's default: best of five -1.33 ± 3.87, average lineup +1.40 ± 2.82; its best was the
  higher on 5 of 11 slates. Level within noise. In the 10 games that ended in a named script, the lineup built for
  that script averaged 89.0 against 85.1 for an average default lineup (run 6: 91.2 against 85.0).
- Carolina at Tampa Bay (the owner's test case): the script set's best was the lineup built for "Carolina controls",
  147.8 points; the default five's best averaged 144.5; the best possible was 179.5.

**What this means.** Run 7's larger test showed a script set beating five lineups built around the five best
captains. Against this app's own five, which already vary, eleven real slates show no difference at the top. So the
script build is offered as the owner's tool for a game he has a view on, labeled as such, and the page says the two
were level. It is not described as better than the usual build.

**Tests.** JavaScript suites 86 of 86 (3 new: the rules in the solver and the builder, the lift table equal to the
research file, script sets and their labels). Python suites all pass (bets 23, blend switch 13, DFS refresh 35,
live feed 19, live touchdowns 24, odds feed 64, grading). In a browser at phone size: 16 new checks on the script mode
and the switches, and the 25 existing DFS checks, all pass. Feed requests: none.

**Limits.** One week of real single-game slates. The script lineup is the solver's best for the adjusted
projections, and the solver is a quick search, not an exact one (run 6); the exact search is still in the queue.
Script choice on multi-game slates is untested.

**Decision.** Items A and B are built and wait for "push and publish". Next: item C (the learning loop), then the
injury and quarterback items from run 10, the correlation cap for sets of five, the exact single-game search, the two
simulation accuracy fixes from run 11 and the measured stack numbers on the page.

## Run 13 — Thu Dec 3 2026, 1:45 PM ET — build day, part 2: the learning loop (item C), injuries and quarterbacks

**What was built.** Nothing new was researched; these are the changes that passed their tests in runs 8 and 10.

*1. Learning from results (owner's item C)* — a new section at the bottom of the DFS tab, closed until opened.
- **The weekly check.** For each finished week, three alternative settings are rebuilt on every finished single-game
  slate in the app's record of past slates and scored with the real points, next to today's settings: allow two
  running backs from one team; no defense beside the opposing quarterback at captain; a game-script set in place of
  the usual five. Four seeds per slate. It runs in the page when the owner taps "Check Week N" (the open question
  from run 8): a week of 11 slates took 33 seconds in the test browser. Running it inside the refresh would have
  meant changing a scheduled task.
- **The rule** (tested in run 8): a change is proposed only with 6 weeks on record, 5 of the last 6 better on
  average, and the 90% range of those weeks pooled (8 or more slates) above zero. The decision uses the best lineup
  of five; the average lineup is shown beside it. A proposal shows a button; the owner applies it and can undo it.
  It then becomes that person's default on single-game slates. Nothing changes on its own.
- **Recorded winners.** The owner picks a finished single-game slate and enters the winning lineup (captain first),
  and optionally the contest, its size and the score the site showed. The app checks the lineup could have been
  entered (six players, one captain, under the cap, both teams), then shows its score by our grading, the best
  possible lineup's score (a new exact search over every captain), the usual five for that slate, the final score
  and how the winner was built. A tally stands beside how often each pattern happens anyway. Winners never set
  anything: in run 8 copying the last four winners would have dropped the one-back rule 12% of the time.
- Everything is kept in the person's own private space. No database rule, shared data or scheduled task changed.

*2. Injury report (run 10).* The projections file now records which week's injury report its statuses come from.
- A report for the slate's own week: Out and Doubtful players leave the pool whatever the salary file says.
  Questionable running backs, receivers and tight ends count at 70%, labeled with the number before the cut, with a
  switch on the slate step. Questionable quarterbacks are flagged only (they played 53% of the time, 85 cases: no
  tested number). A number from the owner's own projections file is never discounted.
- Last week's report: every status reads "listed Out in Week 12; no report yet for Week 13" and changes nothing.
  The slate step says which week's report is on hand.
- An older data file with no report week behaves exactly as before.

*3. Quarterbacks (run 10).* The page now withdraws a quarterback's projection whenever DraftKings prices a teammate
higher (before: only when 12% higher). Equal prices name no starter. The projections file's "source" for each team's
quarterback is now truthful: "DraftKings salaries" only when DraftKings' starter is the one projected; otherwise it
says he was passed over because the injury report on hand lists him out, or names the depth chart or last game's
passes.

**Re-tests on real results.**

| Check | Result |
|---|---|
| Week 12 weekly check as the app runs it (11 real single-game slates, 4 seeds): two backs allowed, against today's one-back rule | best of five -0.6 points a slate (90% range -1.7 to +0.4); average lineup -1.0 |
| The defense rule switched on | best of five -1.0 (-1.7 to -0.2); average lineup -0.6 |
| Script set in place of the usual five | best of five +0.3 (-3.1 to +3.7); average lineup +1.4 |
| The rule on that one week | no proposal for any of the three: 1 of 6 weeks on record |
| CAR @ TB winner entered in the test browser (Hubbard captain, Young, Coker, Panthers, Irving, Evans) | 179.5 by our grading = 100% of the best possible (179.5); the usual five's best 156.4 (87%) |
| Week 12 injury statuses as the rule would have used them (file made Sunday Nov 29) | 18 players Out or Doubtful: none played; 132.2 projected points removed, 0 scored |
| Week 12 Questionable backs, receivers, tight ends (8) | projected 72.7; at 70% 50.9; scored 14.5 (four sat). The cut moved the right way; that week was worse than the long-run 69% |
| Real Week 13 files through the changed projections step | all 292 player projections unchanged; San Francisco and the Chargers now carry the truthful source label; 26 teams "DraftKings salaries" |

The Week 12 numbers for the two single-game rules agree in direction with run 12 (one back +1.1, defense rule -1.9
with more simulated slates per build). One week decides nothing; that is what the rule is for.

**Tests.** 93 JavaScript unit tests (7 new), 38 Python checks on the DFS refresh (3 new), the other Python suites
unchanged (23, 13, 19, 24, 64, grading ok). Browser at phone width: 25 checks on the learning section (including a
stand-in database to confirm only the person's private document is written, a reload, and the propose-apply-undo
path with made-up weeks), 12 on the injury line, plus the 16 and 25 existing DFS checks. All pass.

**Not built in this run** (queued for 7:45 PM): the flag for players who missed recent games, the correlation cap for
sets of five on multi-game slates, the two simulation accuracy fixes from run 11 with their before/after comparison,
the measured stack numbers beside the stack option, DraftKings' season average in archive rows. The DraftKings
standings reader still needs a real file.

**To know.**
- The learning rule can first propose something after six checked weeks: Week 17 at the earliest.
- "Out last week, no new report yet" still has no tested number, so those players keep their projection and carry
  the label. Run 10 measured that 41% of them play.
- The weekly check compares against the app's built-in defaults. A setting the owner applied keeps being measured
  the same way, and the page says when it no longer meets the rule.

**Decision.** Built and committed locally; waits for "push and publish". Next run: the remaining queue above, then
Friday's re-test and freeze.

## Run 14 — Thu Dec 3 2026, 7:45 PM ET — build day, part 3: the rest of the queue, and a check that changed one decision

**What was built.** Nothing new was researched. No feed requests, nothing pushed or published.

1. **Measured stack numbers beside the stack option** (queue, run 11). The text under "Stack rule" now gives what
   stacks did on real results: lineups of equal projection that differ only in the stack reached the top 1% of
   comparable lineups 0.75% of the time with no stack, 0.93% with quarterback + 1, 1.19% with + 2, 1.02% with + 1 and an
   opponent, 1.32% with + 2 and an opponent (101 weeks, 2021-2026). It says this is a place among matched lineups, not
   in a real contest, and that a forced rule cost 0.4 to 0.95 points of projection (+ 1) and 1.1 to 3.7 (+ 2) on four
   test slates, about what the stack is worth. The numbers live in one place (`DFS.STACK_MEASURED`); the builder does
   not use them.
2. **Flag for players back from missed games** (queue, run 10). The refresh now marks a running back, receiver or
   tight end who averaged 8+ DraftKings points over his last four games and has sat out his team's finished games
   since (`missed_games()` in `refresh/dfs.py`; a stat line or an offensive snap counts as playing; a bye is not a
   missed game; a traded player is counted against his new team). The page shows "has not played since Week N (missed
   his team's last K games); no number applied" on the player, and one line on the slate step with the measured
   numbers (72 to 78% of usual points on return against 90% for the rest, 354 player-weeks, a small sample). **No
   projection is changed.** On the real Week 13 files: 9 of 292 projected players are flagged; 6 of them are Out,
   Doubtful or inactive this week and 3 are Questionable; every other field of every projection is identical to
   before (`research/experiments/missed_games_week13.log`).
3. **The score rule for sets of five** (queue, runs 5 and 9): built, but as a **choice that is off by default**
   (next section).
4. **DraftKings' season average kept with archived salary rows.** Slate rows written from now on are
   `[name, pos, team, salary, game, status, dk_avg]`. Rows already in the archive are not rewritten, and every reader
   uses the first six columns.

**Check of the built score rule, before making it the default.** The app's own engine (not the trial copy), real
Week 13 DraftKings salaries, the projections published on Dec 3, 12 seeds, every rate on 4,000 slates not used for
building or choosing. "Fixed limits" is today's default (two lineups share at most 6 of 9, one player in at most 4
of 5). `research/experiments/corr_rule_port_check.js` and `.log`.

| Slate | Plan | Top slice, fixed limits | Top slice, score rule | Change | Cash coverage change | Players in all five |
|---|---|---|---|---|---|---|
| Main | 5 aggressive | 13.71% | 13.64% | -0.07 ± 0.19 (ahead in 3 of 12 seeds) | +0.0 ± 0.6 | 0.4 |
| Main | 3 aggressive + 2 balanced | 13.78% | 13.64% | -0.15 ± 0.22 (5 of 12) | +0.3 ± 0.5 | 0.3 |
| Thu-Mon | 5 aggressive | 15.66% | 16.40% | **+0.74 ± 0.18** (12 of 12) | +0.9 ± 0.6 | 1.4 |
| Thu-Mon | 3 aggressive + 2 balanced | 15.83% | 16.28% | +0.45 ± 0.25 (8 of 12) | -0.2 ± 0.5 | 0.9 |

- Mean change +0.24 points. Clearly ahead in 1 of 4 cells, clearly behind in none. Build time is the same (3.1 and
  3.9 seconds a set either way).
- The bar for making it the default was set after the main slate's two cells were in and before the
  Thursday-to-Monday cells finished: a positive mean **and** at least 3 of 4 cells ahead. It is ahead in 2 of 4.
  **Not met.**
- Across all three tests: Week 12, ahead in 8 of 8 cells (+0.5 to +1.4); Week 13 in run 9, ahead in 4 of 4 by less
  (+0.05 to +0.44); Week 13 today with newer projections, level on the main slate and ahead on Thursday-to-Monday.
  Where it gains, one or more players sit in all five lineups, which the default forbids.
- So: **built as a choice, the default unchanged.** In "I'll set goal and risk", with five tournament lineups on a
  multi-game slate and at least three of them aggressive, a switch offers it; it replaces both limits, and the result
  says which rule applied and how alike the lineups came out (average shared players and score correlation, shown
  for every set now). It is not offered where it was not tested or lost: single games, sets of 2 to 4, cash games,
  highest-ceiling plans. The automatic builder does not use it. Choosing it gives exactly the tested setting (unit
  test).

**Not built, and why.**
- **The two simulation accuracy fixes** (the finer table of ties; the curve rule for top players). They change the
  simulation, the outcome curves in the page and in the refresh code, the model file and every ceiling the app shows,
  on the evening before the freeze. Neither showed a lineup gain, and the queue asked for a comparison of the
  builder's sets on fresh slates first, which did not fit in this run. They stay queued for after the weekend; the
  tested tables and trial code are in `research/experiments`.
- **Exact single-game search for one-off builds.** The exact search is in the engine since run 13 (the weekly check
  uses it), but it has not been timed on a phone, which the queue made a condition.
- **The DraftKings standings reader.** Still no real file to confirm the layout.

**Re-tests after the build.** Engine and page unit tests 97 of 97 (four new: the score rule's scope, the build under
it, the stack numbers, the missed-games flag). Refresh tests 43 of 43 (five new on missed games, one extended for the
archive column); bets 23, blend switch 13, grading ok, live feed 19, live touchdowns 24, odds feed 64. In a browser at
phone width: this run's check 16 of 16 (`research/experiments/browser_run14_check.js`), injuries 12 of 12, learning 25
of 25, game scripts 16 of 16, DFS regressions 25 of 25. No page errors, no sideways scroll.

**What the owner will see after a publish.** The stack numbers at once. The score-rule switch at once (set it
yourself, five lineups, multi-game tournament). The "back from missed games" flag and the archive column only after
the refresh code is pushed and a full refresh has run (corrected in run 19: published, not pushed); until then the page shows no such line (tested with a data
file that lacks the field).

**Decision.** Committed locally; waits for "push and publish". Friday: re-test on Friday's data and freeze; list
exactly what would be published.

## Run 15 — Fri Dec 4 2026, 7:45 AM ET — re-test and freeze; another session's page found on the live app, and merged

**Nothing new was researched or built.** No feed requests, nothing pushed or published.

**What the live check found.** The page published as Version 193 (this session, Dec 3) is no longer the live page.
Another session published a newer one overnight (live page 1,103,663 bytes; five of its published source files
differ from GitHub: `artifact/dfs.js`, `ui/src/dfs.jsx`, `ui/src/store.js`, `tests/dfs.test.js`, `docs/DFS.md`). It
adds two features:

- **Build around players you pick**: name the players to put in every lineup and the ones to leave out; the builder
  fills the rest.
- **Check my own lineups**: type or paste lineups, read them from an entries file, or from a photo or screenshot
  (Claude transcribes the names; the page's `sample` permission now includes images); each lineup is scored like the
  builder's.

That work exists only in the published files; it was never pushed to GitHub. Run 14's commit was built on the last
pushed commit and so did not contain it. **Publishing run 14 as it stood would have removed both features from the
app.** So the build that is frozen today is a merge of the two.

**The merge.** A three-way merge of each of the five files: base = the last pushed commit (`ae4df23`, the sources
of Version 193), theirs = the files published with the live page, mine = run 14 (`3439188`). `ui/src/store.js` is
taken as published (this session had not changed it). `docs/DFS.md` merged without conflict. One conflict in each of
the other three, all of the "both sides added at the same place" kind: the export list in `artifact/dfs.js`, the
page-state line in `ui/src/dfs.jsx`, the appended tests in `tests/dfs.test.js`; both sides were kept in each.

- **One rule at the seam.** The score rule for sets of five (run 14, a choice, off by default) was tested only on
  builds without locked players. With "build around", a locked player is in all five lineups. So the rule is **not
  offered and not applied when any player is locked in** (engine and page; unit test and browser check). Not a new
  finding: it keeps the rule inside what was tested.
- **One sentence.** When a set was built around players, the line that reports the fixed limits adds "the players
  you put in every lineup aside", since a locked player is in more lineups than the limit named.
- **Are the published sources really the live page's sources?** Building them here gives a page of 1,102,506 bytes
  against the live 1,103,117 (without the wrapper). Not byte-identical. All 919 runs of prose text and every test id
  are identical, and the React version is the same; the differences are in minified library code, which points to
  slightly different library versions where the other session builds. That is an inference, not something checked
  further.

**Re-tests on the merged build** (page 1,108,323 bytes).

| Suite | Result |
|---|---|
| Engine and page unit tests (`tests/dfs.test.js` 47, `tests/lib.test.js` 52) | 99 of 99 (run 14's and the other session's, plus the lock assertions) |
| Refresh tests (`tests/test_dfs.py`) | 43 of 43 |
| Bets 23, blend switch 13, grading, live feed 19, live touchdowns 24, odds feed 64 | all pass |
| Browser, phone width: run 14's check | 16 of 16 |
| Browser: injuries 12, learning 25, game scripts 16, DFS regressions 25 | all pass |
| Browser: the other session's two features after the merge (`browser_run15_merge_check.js`) | 8 of 8 |
| Browser: this morning's live Week 13 files (`browser_run15_week13_check.js`) | 10 of 10 |

- **Week 13 as published at 12:08 AM ET today:** 19 DraftKings slates for Sunday and Monday (6 multi-game, 13 single
  games), 281 projected players, the injury report is Week 13's. Nobody carries a game status yet (Out, Doubtful,
  Questionable): those come with Friday's report, which the 8:40 AM ET refresh reads. The page says so ("Nobody on
  this slate is listed Out or Doubtful on it so far"). Default builds of five work on the Main slate and on a single
  game (DAL @ SEA), no page errors, no sideways scroll. The six season files that are not about DFS were the Week 12
  test copies in this check.
- No "back from missed games" line shows on the live data, as expected: the refresh code that writes the field is
  not pushed.

**Frozen. Exactly what a "push and publish" would do** (nothing below happens without it).

1. **Push** the branch `claude/nfl-nerd-repo-j74hx3` to GitHub: run 14's commit and today's. This puts the other
   session's two features into GitHub for the first time (as part of the merged files).
2. **Publish** to the app:
   - the merged page;
   - 8 source files that differ from the live ones: `artifact/dfs.js`, `ui/src/dfs.jsx`, `tests/dfs.test.js`,
     `tests/test_dfs.py`, `refresh/dfs.py`, `docs/DFS.md`, `docs/DFS_RESEARCH_LOG.md`,
     `research/experiments/README.md`;
   - 6 new files under `research/experiments/`: `corr_rule_port_check.js` and `.log`, `missed_games_week13.log`,
     `browser_run14_check.js`, `browser_run15_merge_check.js`, `browser_run15_week13_check.js`.
   - **Not touched:** every data file (21), the other 162 source files, the database and its 11 rules, the page's
     permissions (carried forward as they are, including the image reading the other session added), picks,
     parlays, lines, logins, scheduled tasks.
3. **Before publishing, check the live page again.** If the page or any of the eight files has changed since this
   morning (another publish by the other session), merge again first. A data refresh changes only data files and
   needs no merge.

**What the owner would see after it.** From runs 12 to 14: game-script builds, the single-game rules, the learning
loop, the injury and quarterback rules, the stack numbers, the score-rule switch. The "back from missed games" flag
and the season average in the archive start with the first full refresh after the push. Both of the other session's
features stay.

**What stays open.**
- How the two sessions should work together. Today's merge was only possible because the other session publishes its
  source files. If it publishes again before a push, the merge has to be repeated; if this session publishes without
  looking, its work is lost. One of them pushing to GitHub, or one of them owning the DFS page, would end that.
- Whether the owner entered a DraftKings contest in Week 12 (a standings file would give the first real check).
- Queued for after the weekend, unbuilt: the two simulation accuracy fixes, the exact single-game search for
  one-off builds, the standings reader, more weeks for the score rule.

**Decision.** Frozen as today's local commit; waits for "push and publish". The 1:42 PM run checks that Friday's
refresh brought the game statuses and that the live page is unchanged.

## Run 16 — Fri Dec 4 2026, 1:45 PM ET — Friday's data: the live page is unchanged, game statuses are not in yet, one sentence corrected

**Nothing new was researched.** No feed requests, nothing pushed or published. The only download was the public
injury-report file the refresh itself reads (nflverse).

**Is the live page still the one merged this morning?** Yes. The app is on a newer version because Friday's 8:40 AM
refresh ran (16 data files changed), but the page and all 170 published source files are byte-identical to this
morning's. No second merge was needed.

**Did Friday's refresh bring the game statuses?** No, and it could not have.

- The projections file written at 8:44 AM ET has the right report week (`inj_week` 13), and none of its 281 players
  carries a status.
- The public report itself, downloaded at 1:45 PM ET: Week 13 rows for 27 teams (319 rows), almost all practice
  notes. A game status (Out, Doubtful, Questionable) exists only for the two teams that played on Thursday (5 Out, 2
  Questionable). None of the 26 teams on this weekend's slates has one yet; Seattle, which plays on Monday, has no
  rows at all.
- That is the league's timetable: teams give game statuses on Friday afternoon (Saturday for a Monday game). The
  first refresh that can carry them is **Saturday's at 8:40 AM ET**. Until then the app's own rules (leave out Out
  and Doubtful, count Questionable backs, receivers and tight ends at 70%) have nothing to act on.
- **What protects a Friday build meanwhile:** DraftKings' own marks in the salary list, which the app has always
  used to leave players out. On the Main slate they leave out 79 players (5 of them projected for 5 or more points,
  among them Dallas Goedert, Colston Loveland, Kimani Vidal and Antonio Williams) and mark 51 as questionable, who
  are flagged in the player list but **not** discounted.

**One sentence corrected.** On Friday's data the slate step read: "Injury report: Week 13 (this week's). Nobody on
this slate is listed Out or Doubtful on it so far. Nobody with a projection is listed Questionable." True, but it
reads as an all-clear when the statuses are simply not published. The line now adds, when the report names nobody:
"Teams give game statuses on Friday afternoon (Saturday for a Monday game), and a report without them names nobody,
so this can change at the app's next full refresh." And in every case, when the salary list carries marks: "By the
site's own marks in the salary list, 79 players on this slate are left out and 51 are marked questionable (flagged,
not discounted)." Text only; no rule, projection or build changes.

**The frozen engine on every slate of the weekend** (`research/experiments/friday_slates_check.js` and `.log`):
Friday's live projections and salaries, one default set of five on each of the 19 DraftKings slates (6 multi-game,
13 single games). 19 sets built, 0 with a problem (five lineups, every spot filled, within the cap, nobody who is
listed out, the limits kept); 16 seconds for all of them.

**Re-tests on the build with the new sentence** (page 1,108,873 bytes).

| Suite | Result |
|---|---|
| Engine and page unit tests | 99 of 99 |
| Refresh tests 43; bets 23, blend switch 13, grading, live feed 19, live touchdowns 24, odds feed 64 | all pass |
| Browser, phone width: Friday's live Week 13 files (one check added for the new sentence) | 11 of 11 |
| Browser: run 14's check 16, injuries 12, learning 25, game scripts 16, DFS regressions 25, the merge check 8 | all pass |

**The publish list, as it stands now.** Same actions as in run 15. The page is the one built in this run. The same
8 source files differ from the live ones (`ui/src/dfs.jsx` now with the sentence). New files under
`research/experiments/`: 8 (the 6 listed in run 15 plus `friday_slates_check.js` and its log). Everything named as
untouched in run 15 stays untouched.

**Decision.** Frozen as today's second local commit; waits for "push and publish". Saturday's 1:42 PM run checks
that the 8:40 AM refresh brought the game statuses and that Out, Doubtful and Questionable players are handled on
the live data.

## Run 17 — Fri Dec 4 2026, 7:45 PM ET — the live page changed again; second merge; the freeze as it stands tonight

**Nothing new was researched.** No feed requests, nothing pushed or published. Downloads: the public nflverse files
the refresh itself reads.

**What the live check found.** Between 1:45 PM and 7:45 PM ET the other session published a new page (1,117,321
bytes) and six changed source files: `artifact/dfs.js`, `ui/src/dfs.jsx`, `tests/dfs.test.js`, `tests/test_dfs.py`,
`refresh/dfs.py`, `docs/DFS.md`. GitHub is unchanged (still the commit of Version 193). Data files are unchanged
since Friday's 8:44 AM refresh. Its guide describes two additions:

- **Build styles** (a fourth way to build in step 3): Safe, Upside and All in, the same style for every lineup or
  one per lineup, each with three switches (rank by ceiling, a different captain or quarterback in each lineup, a
  receiver captain with his own quarterback or a quarterback with two pass catchers), and a list under every lineup
  of why each player is in it. Its own note: "Not tested against real contest results: styles shape the build, they
  are not chances of winning."
- **One kicker per team** in the refresh: only the kicker expected to kick is projected (depth chart, then the
  week's roster, then whoever kicked last); the others are listed as "not the kicker this week". Its reason: in
  Thursday's single game an inactive kicker was projected and the builder put him in all five lineups.

**The kicker fix is not in force.** (**Corrected in run 19:** the scheduled refresh takes its code from the files published with the app, not from GitHub.) It lives in `refresh/dfs.py`, and the scheduled refresh runs the code that is
on GitHub. Until someone pushes, Saturday's 8:40 AM refresh still projects every kicker the old way. This
morning's live file projects 33 kickers, 3 teams with more than one.

**The second merge.** Base = the other session's files as merged this morning (for the two refresh files, the last
pushed commit), theirs = tonight's published files, mine = run 16's commit. `tests/test_dfs.py` merged without
conflict. Seven conflicts in the other five files, each a case of both sides adding at the same place:

| File | Conflict | Kept |
|---|---|---|
| `refresh/dfs.py` | `missed_games()` and `kicker_starters()` added at the same spot | both |
| `artifact/dfs.js` | the set-up line of the choosing loop | their plan source, with the score rule's limits |
| `artifact/dfs.js` | the head of the choosing loop | the two score helpers, then their loop head |
| `artifact/dfs.js` | the checks on each candidate | their two limits, then the score check |
| `artifact/dfs.js` | the export list | both sides' names |
| `ui/src/dfs.jsx` | the page-state line | one line with both sides' fields |
| `tests/dfs.test.js` | tests appended by both | both |
| `docs/DFS.md` | the tests row | one row with the new counts |

- **One rule at the seam, as this morning:** the score rule (a choice, tested only on plain builds of five) is never
  applied to a style build. The page does not offer it there either.

**Does the merged refresh code work on real data?** Run on tonight's public files and Friday's live salary and
slate files (`project()`, 7 seconds):

- All 281 projected players are identical to this morning's live file apart from the new flag; defenses and the
  model are identical.
- Kickers: 33 before, 28 now, one per team (27 from the depth chart, 1 from the most recent game); six are now
  listed as "not the kicker this week" (Harrison Butker, Joshua Karty, Blake Grupe, Harrison Mevis, Nick Folk, Zane
  Gonzalez) and one new kicker is added and flagged as new to his team (Justin Tucker).
- Back from missed games: 9 players flagged, 6 of them playable on the Main slate (Tee Higgins, Josh Jacobs,
  Bhayshul Tuten, Parker Washington, Denzel Boston, Jordan Watkins). A flag only, as built.
- A default set of five on each of the 19 weekend slates with these projections: 19 built, 0 with a problem.
- Game statuses: the public report is unchanged since 1:45 PM (still only the two Thursday teams), so Friday
  afternoon's statuses had not reached it by 7:45 PM ET.

**Re-tests on the merged build** (page 1,122,039 bytes).

| Suite | Result |
|---|---|
| Engine and page unit tests (`tests/dfs.test.js` 49, `tests/lib.test.js` 52) | 101 of 101 (two more: the other session's) |
| Refresh tests (`tests/test_dfs.py`) | 46 of 46 (three more: the other session's kicker tests) |
| Bets 23, blend switch 13, grading, live feed 19, live touchdowns 24, odds feed 64 | all pass |
| Browser, phone width: build styles after the merge (`browser_run17_styles_check.js`) | 12 of 12 |
| Browser: run 14's check 16, injuries 12, learning 25, game scripts 16, DFS regressions 25, the first merge check 8, Friday's live Week 13 files 11 | all pass |

**Not tested here:** whether style builds do better in contests. Nobody has tested that, and the other session says
so on the page. This run only checked that they still build, show and explain themselves after the merge.

**The publish list tonight** (nothing below happens without "push and publish").

1. **Push** the branch `claude/nfl-nerd-repo-j74hx3`: four local commits. This puts both sessions' work on GitHub,
   and from the next refresh on (corrected in run 19: that follows from the publish, not the push) the scheduled refresh uses the kicker fix and writes the missed-games flag and the
   season-average column.
2. **Publish:** the merged page; the same 8 source files as before (`artifact/dfs.js`, `ui/src/dfs.jsx`,
   `tests/dfs.test.js`, `tests/test_dfs.py`, `refresh/dfs.py`, `docs/DFS.md`, `docs/DFS_RESEARCH_LOG.md`,
   `research/experiments/README.md`); 9 new files under `research/experiments/` (the 8 of run 16 plus
   `browser_run17_styles_check.js`). Data files, the database and its 11 rules, the page's permissions and the
   scheduled tasks stay as they are.
3. **Check the live page again first.** This is the second time in a day the page changed under the freeze.

**What stays open.** The same question, now urgent: the two sessions are building the same page at the same time
and only one of them reaches GitHub. Each publish by the other session costs a merge here, and its refresh fixes
do not run until this branch is pushed. The owner's choice of who owns the DFS page, or a rule that the other
session's work is pushed before it is published, would end that.

**Decision.** Frozen as tonight's local commit. Saturday: check the live page and the 8:40 AM refresh, then the
final summary.

## Run 18 — Sat Dec 5 2026, 7:45 AM ET — the injury rules on real game statuses, an hour before the refresh

**Nothing new was researched or built.** No feed requests, nothing pushed or published. Downloads: the public
nflverse files the refresh itself reads.

**State of things.** The live page is the one merged last night (unchanged). GitHub is unchanged. The live data is
still Friday morning's; the next full refresh is today at 8:40 AM ET.

**The statuses are in.** The public report at 7:42 AM ET has Friday afternoon's game statuses: for Week 13, 60
Out, 3 Doubtful and 88 Questionable, for 24 of the 26 teams on this weekend's slates (Dallas and Seattle play on
Monday; theirs come today).

**Test: the frozen code on those statuses, before the app has them.** A copy of Friday's live slate file was given
each candidate's status by the refresh's own rule (`research/experiments/week13_statuses_patch.py`), then the merged
refresh code and the frozen page ran on it.

- **Refresh** (`project()`, 9 seconds): of the 224 candidates 15 are Out and 20 Questionable. Among the 281
  projected players 12 are Out and 20 Questionable. Three quarterbacks are Out (Drake Maye, Tyler Shough, Carson
  Beck); the quarterbacks projected for those teams are their replacements (Tommy DeVito, Spencer Rattler, Kedon
  Slovis), the same ones DraftKings prices as starters. The work of players who are out moves to teammates, as
  built before this week (113 players' inputs change). Kickers 28, one per team.
- **Main slate, engine:** 12 players are left out by the report. **Seven of them are marked only "Q" in
  DraftKings' Friday list** (Bhayshul Tuten, Parker Washington, Cam Skattebo, Deebo Samuel Sr., Brenton Strange,
  Chimere Dike, Jahan Dotson): without the report rule (built in run 13, live since Version 193) they would still
  be offered at full projection. 13 Questionable backs, receivers and tight ends are counted at 70% (for example
  Malik Nabers 14.8 to 10.4, DeVonta Smith 16.2 to 11.3, Josh Jacobs 11.3 to 7.9). Three Questionable quarterbacks
  are flagged with no number applied (Joe Burrow, Justin Herbert, Michael Penix Jr.).
- **The other direction:** at least 13 players DraftKings marked "Q" on Friday morning carry no status on the
  official report (James Cook, Brock Purdy, Saquon Barkley among them). They stay at full projection, which is what
  the report says.
- **All 19 slates:** 19 default sets of five built, 0 with a problem, nobody listed Out in any of them
  (`week13_statuses_slates.log`).
- **Browser, phone width** (`browser_run18_statuses_check.js`): 11 of 11. The slate step names the players left
  out, lists who is counted at 70%, no longer says that statuses are still to come, and names only playable
  players as back from missed games (four on the Main slate now: two of last night's six are Out).

**What this does and does not show.** The rules do what they were built to do on a real Friday report. It does not
show that 70% is the right number for these 13 players: that was measured on 2021-2026 as a group (69% of an
unflagged player's points) and each week is a small sample. Monday's results will say how this week went.

**For the owner before the refresh runs.** Until 8:40 AM ET the live data still has no report statuses, so those
seven players are still in the pool at full projection. Lineups built on Friday should be rebuilt after the
refresh.

**A correction to run 17's emphasis.** (Run 19 corrects the premise too: the fix was already in the published files the refresh uses.) Run 17 said the kicker fix is not in force until the branch is pushed. That
is true, but checked today it changes nothing this weekend: on all 13 single-game slates the same two kickers are
projected with and without it (the six extra kickers are not in DraftKings' lists for these games). There is no
weekend reason to hurry a push for it.

**The publish list.** As in run 17, same page (built last night, 1,122,039 bytes), same 8 source files. New files
under `research/experiments/`: 12 (the 9 of run 17 plus this run's three).

**Decision.** Nothing to change; the freeze stands. The 1:42 PM run checks that the 8:40 AM refresh brought the
statuses to the live app and compares them with the lists above.

## Run 19 — Sat Dec 5 2026, 1:45 PM ET — the refresh brought the statuses; and a correction about where the refresh gets its code

**Nothing new was researched or built.** No feed requests, nothing pushed or published.

**Did the 8:40 AM refresh bring the game statuses to the live app?** Yes. It ran at 8:40 and finished at 8:44 AM
ET. The live projections now carry 14 Out and 22 Questionable players (every one of the 32 expected from this
morning's test, plus four more: David Njoku and Zachariah Branch Questionable, Kayshon Boutte and Brenen Thompson
Out). The salary list was re-read too: DraftKings now marks 26 players on the Main slate OUT and 22 Q (Friday: 9
OUT, 4 D, 51 Q), and none of the players the report lists Out is still marked only Q.

**Checks on the live data.**

| Check | Result |
|---|---|
| A default set of five on each of the 19 weekend slates, live projections and salaries | 19 built, 0 with a problem, nobody listed Out in any |
| **The page that is live now**, in a browser at phone width, on the live data | 9 of 9: 13 players left out by the report on the Main slate and named, 15 Questionable players counted at 70% and listed, a default build uses none of the 13, no page errors |
| The frozen (unpublished) page on the same data | 11 of 11 |
| The archive of slates | same 39 slates and 2 weeks as Friday; the 19 current slates were re-read with today's marks; nothing lost |

**A correction: where the scheduled refresh gets its code.** Runs 14, 15 and 17 said the refresh runs the code on
GitHub. That was wrong. The stored task reads the refresh code from the source files **published with the app**
(`src/refresh/*.txt`) each time it runs. Checked two ways: the task's own instructions, and this morning's data,
which has one kicker per team and the "not the kicker this week" rows although GitHub does not have that code.
What follows:

- **The other session's kicker fix has been in force since this morning's refresh** (28 kickers, one per team).
  Run 17's statement that it was not in force was wrong.
- **This session's refresh changes (the missed-games flag, the season average in the archive) take effect when the
  merged `refresh/dfs.py` is published,** at the next full refresh after that (Tuesday 8:40 AM ET, unless the
  refresh is run by hand). A push alone changes nothing in the app.
- **A publish therefore also replaces the refresh code the app runs** with the merged file. That file was tested
  with 46 unit tests and two runs on real Week 13 files (runs 17 and 18): every projection identical to the live
  code's apart from the new flag, same kickers.
- **A push is the copy on GitHub and nothing more,** but it is the only copy of both sessions' work outside the app
  and the two sessions' own machines.

**The publish list.** Unchanged from run 18: the page built on Friday evening (1,122,039 bytes), the same 8 source
files, 12 new files under `research/experiments/`. The live page and its published sources have not changed since
Friday evening's merge (page checked by its fingerprint; data files changed, as they should).

**Decision.** Nothing to change; the freeze stands. The 7:42 PM run writes the final summary and ends the scheduled
research runs.

## Final summary — Sat Dec 5 2026, 7:45 PM ET — run 20, the last scheduled run

**Nothing new was researched or built in this run.** No feed requests, nothing pushed or published.

**State at the end.**
- **The live app:** the page the other session published on Friday evening (unchanged since; same version and
  fingerprint as at 1:45 PM). Its data is this morning's 8:40 AM refresh.
- **GitHub:** the commit of Version 193 (Thu Dec 3). It has neither session's work since then.
- **This session, local only:** seven commits on top of that one (runs 14 to 20).
- **Tests tonight:** engine and page unit tests 101 of 101, refresh 46 of 46, bets 23, blend switch 13, grading,
  live feed 19, live touchdowns 24, odds feed 64: all pass. The page rebuilt from the committed sources is
  byte-for-byte the one the browser checks of runs 17 to 19 ran on (125 checks on the build, 11 on real statuses).

**How much the numbers below can carry.** Three kinds of evidence were used, and they are not equal:
real results of past seasons with stand-in salaries; the app's own builder on Week 12's 11 real single-game slates
(small); and simulated slates against an assumed field. **Nothing in this log was tested against a real contest:**
no real standings, no real ownership, nobody's real finish. Each "±" is as defined in the run it comes from.

### 1. What improved, measured on real results

In the app since Version 193 unless marked "local".

| Change | The numbers | Run |
|---|---|---|
| Players the week's injury report lists Out or Doubtful are left out, whatever the salary list says | 332 such player-weeks, 2021-2026: 0.3% played. Week 12: 18 players, none played, 132 projected points removed. Friday Dec 4: seven players the report listed Out were marked only "Q" in DraftKings' list; the rule left out all seven | 10, 13, 18 |
| A Questionable running back, receiver or tight end counts at 70%, labeled, with a switch | Fitted on 2021-2024 (503 player-weeks: 0.69 of the usual level), checked on 2025-2026 (146): 15.6% of squared error removed (90% range 5.9% to 25.9%). This week: 13 to 15 players on the Main slate. How it did this week: not known until Monday | 10, 13, 19 |
| Last week's report is no longer shown as this week's | Of 408 players listed Out the week before and still on the team, 41% played the next game | 10, 13 |
| Quarterback: withdraw a projection whenever DraftKings prices a teammate quarterback higher | Week 12: DraftKings' dearest quarterback was the main passer on 24 of 24 teams, including all 5 where the gap was under the old 12% line. One week | 10, 13 |
| Single games: at most one running back per team (owner's item B) | 979 past lineups with two backs from one team: the one-back version scored +1.15 ± 0.40 real points and was near the best possible 23.3% of the time against 20.7%. With the app's builder on 11 real slates: best of five +1.08 ± 1.15, the same direction, not separable from zero at that size | 7, 12 |
| A full refresh on Saturday morning | Observed once: today it ran 8:40 to 8:44 AM ET and brought 14 Out and 22 Questionable players to the app. Before it, a lineup built on Saturday saw none of Friday's statuses | 10, 19 |
| A flag on players back from missed games (**local**) | Back after 1, 2, 3 or more missed games (208, 68, 78 player-weeks) they scored 78%, 72%, 77% of their average against 90% for players who had not missed. A flag and a line only: no number is applied, the samples are too small for a discount | 10, 14 |

### 2. Built as a choice; not shown to beat what the app already did

| Change | The numbers | Where |
|---|---|---|
| Game-script builds (owner's item A) | 1,538 past games: the best of five script lineups scored 101.3 real points against 97.9 for five lineups built around the five best captains (+3.41 ± 0.25; 2026 alone +3.61 ± 0.74). About two thirds of that is variety of any kind (the same set with the script effects shuffled: 100.0). **Against the app's own builder** on 11 real single games: 99.5 against 100.8 for the usual five (-1.3 ± 3.9), level within noise | in the app |
| Learning loop (owner's item C) | Replayed over 102 past weeks, "5 of the last 6 weeks agree" proposed the truly good change 90% of the time and the two bad ones never; "3 of the last 4" proposed a bad one 17% of the time. In the app it has one week on record (Week 12) of the six it needs, so it has proposed nothing yet | in the app |
| Score rule for sets of five on multi-game slates | Simulated slates only. Week 12: ahead in 8 of 8 cells (+0.5 to +1.4 points of "at least one lineup in the top slice"). Week 13: ahead by less (+0.05 to +0.44). The built version: level on the main slate (-0.07 ± 0.19, -0.15 ± 0.22), ahead on the Thursday-to-Monday slate (+0.74 ± 0.18, +0.45 ± 0.25). That did not meet the bar for a default, so it is a switch that is off | local |
| The measured stack numbers beside the stack option | Real results 2021-2026, at equal projection: top 1% of comparable lineups 0.75% with no stack, 0.93% with a quarterback and one teammate, 1.19% with two, 1.32% with two and a player from the other team. Information for the owner's choice, not a rule | local |
| The defense rule (no defense beside the opposing quarterback at captain) | It did not pass (see 3). It exists as a switch that is off unless the owner turns it on | in the app |

Also local, with nothing to measure: the two limits as choices on the page and a line saying how alike a set's
lineups are; two sentences on the injury line (statuses not published yet; the site's own marks counted);
DraftKings' season average kept with each archived salary row.

### 3. What did not pass, and was dropped or left as it was

| Idea | The numbers | Decision |
|---|---|---|
| No defense beside the opposing quarterback at captain (item B) | 431 past lineups: -1.4 ± 0.58 real points without that defense. With the app's builder on 11 real slates it cost 1.90 ± 1.01 on the best of five | not a default |
| Captain chosen by ceiling instead of projection (item B) | 1,538 games: -1.31 ± 0.28 real points | dropped |
| A stack rule on every tournament lineup | A stack is worth 1.9 points at the top 1% (one teammate) and 4.2 (two) on 101 real weeks, but forcing it costs 0.4 to 0.95 and 1.1 to 3.7 points of projection. Gain minus cost by slate: +0.1, 0.0, +0.5, -0.3 and -1.3, 0.0, -0.5, +0.6 | no change; stays an option |
| The score rule on single games, and with 2 to 4 lineups | Single games: worse on 2 of 4 (top slice -2.3 to -2.7 points). Small sets: -1.08 ± 0.24 on a 3-game slate | dropped there |
| No limits at all | Cash coverage down about 1 to 2.5 points everywhere | dropped as a default |
| One lineup picked by its chance of a top finish | Six slates: -0.29 to +0.13, each ± about 0.14 | no change |
| Changing a goal's rule or a position's projection because of Week 12 | The three goals did not separate on real results; the position gaps are within one week's noise | no change |
| Sportsbook prop lines blended into projections | One week, 50 players: typical miss 4.79 (app), 4.62 (market), 4.66 (blend). Barely clears zero, and under the one-pull rule the lines arrive about an hour before kickoff | not built; needs more weeks |
| From the first evening (run 1b, 1c): an aggressive rule on overshoot, even sit-outs, a swap-search toward ceilings, one model of fantasy points | None better on fresh slates | dropped |

### 4. Passed or pending, but not built

| Item | Why not |
|---|---|
| Two simulation accuracy fixes: separate ties for the second receiver and first tight end (0.32 and 0.25 against one shared number), and narrower curves for the highest-projected players (9% too wide today, 4% with the change) | Accuracy fixes, not gains: sets built with the first were no better on fresh slates (-0.3 to -0.7, within noise). They change every simulated number in the app, so they need a builder comparison first. After the weekend |
| Exact search for one-off single-game builds | The app's solver missed the true highest-projection lineup in 4 of 11 slates (by 0.5 to 0.9 points). The exact search is in the engine (the weekly check uses it) but has not been timed on a phone |
| Reading a DraftKings contest standings file | No real file on hand to confirm its layout. It is also the only free source of real ownership, which the ownership estimate and a field that piles onto obvious plays (real 65-71% against our 31%) both wait for |
| A discount for players back from missed games | Samples too small; the flag is built |

**Never worked on** (agenda items 10, 11 and 13): Showdown extras such as duplication; defense and kicker
projections (the kicker model has no skill); late swap and the FLEX spot.

### 5. The other session's work (in the app; not researched or tested in these runs)

- Contest finder (Dec 2). Build around players, and check my own lineups, with photo reading (Dec 3). Build styles
  (Safe, Upside, All in) with "why each player" (Dec 4): by its own note, not tested against real contest results.
- One kicker per team in the refresh (Dec 4). In force since this morning's refresh: 28 kickers, one per team, where
  Friday's file projected 33 with three teams doubled.
- This session merged both of its publishes into the frozen build and re-ran every suite each time (runs 15, 17).

### 6. Corrections made along the way

- Runs 14, 15 and 17 said the scheduled refresh runs the code on GitHub. It runs the refresh files **published with
  the app** (found in run 19). So the other session's kicker fix was already in force, and this session's refresh
  changes start with a publish, not a push.
- The page size quoted since run 17 (1,122,039) is the build script's count of characters; the file is 1,122,047
  bytes.
- The owner's items and four queue rows still said "local, awaits push and publish" for work that went out in
  Version 193. Corrected tonight.

### 7. What awaits "push and publish"

1. **Push** the branch `claude/nfl-nerd-repo-j74hx3`: seven local commits. This is a copy on GitHub and changes
   nothing in the app, but it is the only copy of either session's work since Thursday outside the app.
2. **Publish**
   - the merged page (both sessions' work; 1,122,047 bytes);
   - 8 source files that differ from the live ones: `artifact/dfs.js`, `ui/src/dfs.jsx`, `tests/dfs.test.js`,
     `tests/test_dfs.py`, `refresh/dfs.py`, `docs/DFS.md`, `docs/DFS_RESEARCH_LOG.md`,
     `research/experiments/README.md`;
   - 12 new files under `research/experiments/`.
   - **This also replaces the refresh code the app runs** (`refresh/dfs.py`): the missed-games flag and the
     season-average column start at the next full refresh after the publish (Tuesday 8:40 AM ET; **corrected Dec 6:**
     the hourly game-day refresh is a full refresh too, see the last entry). Checked on real
     Week 13 files in runs 17 and 18: every projection identical to the live code's apart from the new flag.
   - Untouched: the 21 data files, every other source file, the database and its 11 rules, the page's permissions,
     the two refresh tasks.
3. **Before publishing, the live page is checked again.** If the other session has published in the meantime, its
   changes are merged and the suites re-run first, as in runs 15 and 17.

What the owner would see after a publish and not before: the stack numbers, the missed-games line, the score-rule
switch, the limits as choices, the "how alike" line, and the two new sentences on the injury line.

### 8. Open with the owner

- **"Push and publish", or not.**
- **Who owns the DFS page.** Two sessions build the same page and only this one reaches GitHub; each publish by the
  other costs a merge here.
- **A real contest file.** A DraftKings entrant can download a contest's standings for about ten days after it
  ends. One file from this weekend would give real ownership and a real finish, which nothing in this log has.

### 9. After the weekend (nothing is scheduled; each needs the owner to ask)

Monday: how the 70% discount and the players left out did in Week 13. Week 13 becomes the second of the six weeks
the learning rule needs once Tuesday's refresh has graded it. Then: the two accuracy fixes with a builder comparison,
the exact search after a phone timing, the standings reader when a file exists, more weeks for the score rule.

### 10. The scheduled research runs are ended

Both "DFS lineup research" tasks ("Nov 29-30" and "Dec 1-5") were switched off at 7:50 PM ET, as the owner's
instructions for this run said. They are disabled, not deleted (deleting a task also deletes the sessions it
started), so they will not run next year; they can be deleted from the app's list of scheduled tasks at any time.
The hourly task and the Tuesday, Friday and Saturday refresh were not touched.

## Published — Sun Dec 6 2026, about 9:30 AM ET

**The owner said "push and publish"** on Sunday morning.

- **Pushed:** the branch `claude/nfl-nerd-repo-j74hx3`, seven commits (`ae4df23..f20967b`), then this record.
- **Published:** the merged page (1,122,047 bytes), the 8 changed source files and the 12 new research files
  listed in the final summary. The data files, the database and its 11 rules, the page's permissions and the
  scheduled tasks were not touched.

**Checks before sending.**

- Live sources against the repository: 162 identical, exactly the 8 expected differ. Six of the 8 are the other
  session's Friday-evening files, the same versions merged in run 17; two are this session's own notes from
  Version 193. Since that merge only 11 data files changed (Saturday's refresh).
- **The service refused the first attempt:** Saturday's refresh had republished the app after this session's last
  publish, and a publish has to be built on the live version. So the live page was rebuilt from the live source
  files and compared with the live page, with the minifier's names neutralised. **The app's own code is identical**
  (no difference in `lib.js`, `dfs.js` or the app's pages). The 29 differences all sit inside the UI library: the
  other session's machine had installed a different, apparently newer, build of the MUI packages than the one
  pinned in this repository's lockfile (a style nonce, a shadow-root check and the like).
- **Decision:** publish the tested build. It uses the pinned versions (`@mui/material` 9.5.0): the ones every unit
  test and all 125 browser checks ran on, and the ones the app used through Version 193. No app content is lost;
  the UI library goes back to the pinned version.

**A correction to "Tuesday".** Run 19 and the final summary said this session's refresh changes start with
Tuesday's 8:40 AM refresh. That overlooked the hourly game-day task, which runs the full refresh, DFS step
included, whenever a game kicks off within three hours. The merged `refresh/dfs.py` therefore runs first at
10:05 AM ET today, and the missed-games flag and the season-average column start then. The new step cannot stop a
refresh: it is wrapped so that a failure leaves the projections as they were.

**New on the DFS tab with this publish:** the measured stack numbers beside the stack option; the two limits as
choices; the score-rule switch (off); a line saying how alike a set's lineups are; two more sentences on the
injury line; and, once a refresh has run with the new code, the line naming players back from missed games.

## The other session's Sunday work, brought to GitHub — Sun Dec 6 2026, about 8:50 PM ET

**The owner said "push and publish" again** on Sunday evening.

**What the live app had that GitHub did not.** After Version 208 the other session published three changes (from
its own guide, `docs/DFS.md`):

- **Up to 20 lineups** in one build, in every way of building.
- **Bad-weather cut** (the owner's rules): in open-air games with a kickoff forecast of 15+ mph wind or steady rain
  or snow, quarterbacks, receivers, tight ends and kickers count at 85% (75% when windy and wet) and running backs
  at 110%, with one switch on the slate step. The guide records that its own check of 2023-2026 found running backs
  about 3% *under* projection in such games, and that the owner chose the 110% knowing this. Not tested here.
- The refresh's weekly archive now keeps the weather-adjusted projection, so results grade what the page showed.
- **Published again while this merge was being checked** (labeled "test copy" in its guide, but live in the app):
  an **ownership limit** for Classic builds (a switch, off by default, usable only with an uploaded projection file
  that has ownership; its own look-back on one slate: "no verdict"), and **editing built lineups** (swap a player
  per spot, with the cap and roster rules checked, and "Score the set again"). Not tested here beyond the checks
  below. That second publish was merged the same way: its four changed files were built on the first.

**The merge.** The other session built on Version 208: every addition of this session (score rule, stack numbers,
missed-games flag, archive column, injury lines) is still in its files, so its six changed files and its new
`research/patch_wind.py` were taken as published, then its next four. Nothing to resolve.

**Checks on the merged repository.**

| Suite | Result |
|---|---|
| Engine and page unit tests (`tests/dfs.test.js` 56, `tests/lib.test.js` 52) | 108 of 108 |
| Refresh tests (`tests/test_dfs.py`) | 48 of 48 |
| Bets 23, blend switch 13, grading, live feed 19, live touchdowns 24, odds feed 64 | all pass (their code did not change in the second publish) |
| Browser, phone width: game scripts 16, DFS regressions 25, learning 25, injuries 12, run 14's 16, merge 8, Week 13 11, styles 12, statuses 11 (two data sets) | 147 of 147 after the first merge; 147 of 147 after the second |

- **The page built from the repository has the same app code as the live page.** Compared with the minifier's names
  neutralised, the only differences are the same 29 inside the UI library as this morning: the other session's
  machine has a different build of the MUI packages than the repository's lockfile pins.
- `docs/DFS.md`'s tests row said 51 and 47; the files hold 56 and 48. Corrected.

**Published:** the page built from the repository (pinned UI library, as this morning), this log and the corrected
guide. Every other published file already matched the repository. Data files, the database and its 11 rules, the
page's permissions and the scheduled tasks were not touched.
