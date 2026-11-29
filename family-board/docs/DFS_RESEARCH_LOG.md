# DFS lineup tool: research log

Purpose: find out, from published research and from our own data, how good DFS lineup tools are built, and turn what
holds up into tested improvements for the weekend of Dec 5-6 2026. Three runs a day, Nov 29 through Sat Dec 5.

Rules for every run
- One focused topic per run: the next unfinished item in the agenda below.
- Sources with links. Say whether a page was read directly or only through search summaries.
- If our own data can test the idea, test it on games the model has not seen and write down the numbers.
- End each entry with a decision: **adopt**, **test more**, or **drop**, and update the changes queue.
- Commit locally only. No push, no publish, no changes to scheduled tasks, database rules or production data without
  the owner's explicit say. No purchases. Feed requests: none without the owner's approval.
- Never describe an untested idea as an improvement.

## Agenda
| # | Topic | Status |
|---|---|---|
| 1 | How lineup tools are built: the published methods (this entry) | done Nov 29 |
| 2 | Projections from sportsbook player props: method, and a test design using the feed's free history of finished games | |
| 3 | Grade Week 12: projections vs results by position, floor/ceiling coverage, starters (when nflverse posts Week 12 stats) | |
| 4 | Ownership: what drives it, free ways to estimate it, and whether any free realized-ownership data exists | |
| 5 | Lineup-to-lineup diversity: shared players vs correlation of simulated scores (Hunter, Vielma, Zaman) | |
| 6 | Stacking rules: QB + 1 or 2 teammates, bring-backs; effect on our simulated ceilings and on real past weeks | |
| 7 | The assumed field: opponent-lineup models (Haugh and Singal's Dirichlet model) without real ownership | |
| 8 | Historical salaries for a real backtest: free archives, what this environment can reach, and archiving our own each week | |
| 9 | Small sets (1-5 lineups): single-entry, 3-max and 5-max strategy vs mass multi-entry | |
| 10 | Showdown / single game: captain choice, duplication, kickers and defenses | |
| 11 | Defense and kicker projections: what predicts them (our kicker model has no skill) | |
| 12 | Quarterbacks and injuries: starter detection, backups stepping in, late-week news | |
| 13 | Late swap strategy and the FLEX spot | |
| 14 | Contest selection: rake, field size, payout shape, bankroll for a small player | |
| 15 | Outcome curves: are our floors/ceilings right for stacks (lineup level), not just players | |
| 16 | Thursday: implement the queued changes that passed their tests | |
| 17 | Friday: re-test everything, freeze, prepare the publish list | |
| 18 | Saturday: final summary: what improved, what did not, what awaits "push and publish" | |

## Changes queue
| Change | Evidence so far | Status |
|---|---|---|
| Quarterback starter fix (traded players dropped; starters from DraftKings salaries) | Bug reproduced and fixed; regression tests | built, committed locally, **not published** |
| "Highest ceilings" goal | Tests pass; ceilings 164 vs 157 for the default set on the Week 12 slate | built, committed locally, **not published** |
| Use correlation of simulated lineup scores (not only shared players) to keep a set diverse | Method from Hunter, Vielma, Zaman; untested here | to test (#5) |
| Optional stack rule for aggressive and ceiling builds | Top-10 Milly Maker lineups stack more than the field (one analysis); untested here | to test (#6) |
| Blend sportsbook prop lines into projections | Widely claimed, not measured in what we found; testable with the feed's free history | to test (#2) |
| Archive each week's salaries and our builds, and grade them after the games | No free salary + ownership history found; our own archive is the reliable route | to design (#8, #3) |
| Ownership estimate from salary, projection and position | Needs realized ownership to fit and check; none free so far | blocked on data (#4) |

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
