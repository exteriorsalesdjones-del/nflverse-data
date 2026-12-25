# DFS lineup tool (DFS tab)

Built Nov 29 2026. Status: live in the app since Version 154 (Nov 29 2026); projection model v2 since Nov 30.

## How to use it
Since Dec 7 2026 the tab has four pages: **Build**, **Players**, **My lineups**, **Results** (see "Page layout" below).

1. **Slate and salaries.** The app picks the slate (the one you used last, else the next Main slate). Change it from the list the app imported, or upload the salary file from
   DraftKings ("Export to CSV" on the lineup page) or the player list from FanDuel. The page shows the format, the cap,
   how many players it matched to a projection, the games, and when the salaries and projections were made.
2. **Players and projections.** "Players to know" on the Build page has short lists with Lock and Out on each row;
   the **Players** page shows every player's projection, floor, ceiling, usage and status, sortable, to lock a player
   into every lineup or exclude him. Upload a projections file (any CSV with a player column and a
   projection and/or ownership column) to compare it with the app's numbers or to build from it.
3. **Contest.** Find an imported DraftKings contest with the contest finder (entry fee range, cash games or
   tournaments, "takes all my lineups", sorted by house cut, field, fee or prize pool) or type the details: fee, field size, entries per person, prize
   structure, late swap, how many entries you already have. Uploading your entries file (DraftKings "DKEntries.csv" or
   FanDuel's entries template) counts your existing entries and lets the app fill new lineups into it.
4. **Build.** "Build around players you pick" (step 3, Dec 3) takes the players you want in every lineup and the
   ones to leave out, by typing a name or team; they are the same locks and exclusions as the Lock and Out buttons
   under Players and projections, and the builder fills the other spots within the cap in every build mode. Choose up to 150 lineups (fewer when the contest takes fewer from each person) and the goal: an aggressive / balanced split (five defaults to 3 and 2) or
   **Highest ceilings**, which picks the lineups whose own ceiling (the 85th percentile of the lineup's total on the
   simulated slates, so players who score together count) is highest. Then the value emphasis, the risk, and the
   overlap and exposure limits. The limits still apply to a highest-ceiling set, so it is five different lineups;
   raise "most players two lineups share" to 8 and "most lineups one player is in" to 5 for the literal top five.
5. **Lineups.** Each lineup shows spots, players, games, salaries, salary left, projection, floor, ceiling, its stack,
   why it was built that way, and its value plays with their upside and risk. The set shows cost, exposure, overlap,
   stacks, team spread and the difference between the aggressive and balanced lineups.
6. **Save, export, late swap.** "Save in the app" stores lineups in your private space. "Download upload file" gives
   the file the site's upload page takes; "Fill my entries file" writes lineups into your own entries file. After a
   site confirms an entry, tick "I entered this on the site". "Check swaps for news" proposes replacements for players
   who are out, only in spots whose game has not started; "Re-optimize open spots" improves every open spot.
7. **Check my own lineups** (added Dec 3 2026; on the **My lineups** page). Paste or type lineups you made (one per line or a blank line between
   them; CPT or MVP before the captain; full names, "P. Mahomes" or a team name for the defense), or read them from a
   DraftKings or FanDuel entries file, or from a photo or screenshot ("Read a photo or screenshot": Claude, through
   the page's sample capability, transcribes the names into the box, and the usual name matching checks them). Each is scored like the builder's: projection, floor, ceiling and finish rates
   on the same simulated slates and assumed field for the contest in step 2, with notes (captain, a better captain
   that fits, two backs from one team, no quarterback, unused salary, players out or without a projection, who count
   as 0). The set shows how often at least one cashes or reaches the top slice, the overlap and the exposure, next to
   the builder's lineups when there are some for the slate. Nothing goes to the site.
8. **After the games** (saved lineups on **My lineups**, the report and past slates on **Results**). Once a game's official stats are posted, every saved lineup shows what its players scored
   under that site's rules, spot by spot, and each set shows its best and average score. "How the projections did"
   shows the week's projections against the results: typical miss, and how often players finished above their
   ceiling or below their floor (each is meant to be about 15%). The app never sees contest results, so a score
   never says whether an entry won or cashed.

## Page layout (Dec 7 2026 layout pass, test copy)
The research and measurements are unchanged; only the arrangement is. Full audit, before and after numbers and the
next steps: `docs/UX_AUDIT_DEC7.md`.
- **Four pages** under the DFS tab, each a link (#dfs, #dfs-players, #dfs-mine, #dfs-results). Locks, outs, settings
  and built lineups carry between them.
- **Build:** Slate, Your contests tonight (only when the slate has DraftKings contests; a heading, three buttons and
  a hint until contests are loaded), Contest (type and field size up front; fee, entries and payouts, and the
  DraftKings contest finder, fold open), Players to know, Build lineups (rarely changed switches under "More
  settings", which says how many are changed and opens by itself then), Lineups. Two columns from 1200 px wide.
- **Research notes fold** behind "Why?" or "Details" links; the result stays on screen and the text stays in the page.
- **Build bar** at the bottom while the Build button is out of sight (always on Players); builds from anywhere.
- **Remembered on this device:** lineup count, how to build, the switches, the slate, list and sort choices (browser
  storage, key `fb.dfs.prefs.v1`; never lineups, locks or names). A private window starts from the defaults.

## What is where
| Piece | File |
|---|---|
| Projections for the week, DraftKings import | `refresh/dfs.py` (run from `build_data.py`), coefficients and test results in `refresh/dfs_model.json` |
| Fitting and testing the projection model | `research/dfs_model.py` → `research/dfs_model_results.json` |
| Lineup engine (rules, file readers, optimizer, simulation, late swap, export) | `artifact/dfs.js` |
| Screen | `ui/src/dfs.jsx`; layout pieces (folds, remembered settings, slate pick, Players to know, Build bar) in `ui/src/dfs_ux.jsx`; the four pages in `ui/src/main.jsx`; storage helpers in `ui/src/store.js` |
| Tests | `tests/dfs.test.js` (67), `tests/line_moves.test.js` (3), `tests/limits.test.js` (6), `tests/late_swap_set.test.js` (5), `tests/tracker.test.js` (5), `tests/test_dfs.py` (48); browser checks in `research/experiments/browser_run1*_check.js` (run on the four-page layout through `research/experiments/dfs_subpages.js`), `research/experiments/browser_ux_dec7_check.js` (layout) and `research/experiments/browser_merge_dec7_check.js` (the Dec 7 merge) |
| Data files the page loads on the DFS tab only | `data/dfs.json` (projections), `data/dfs_dk.json` (DraftKings slates, salaries, contests), `data/dfs_results.json` (graded results, recent weeks) |
| The weekly archive (the page never loads it) | `data/dfs_archive.json`: written by `archive()` and `grade()` in `refresh/dfs.py` |
| Each person's contests and lineups | their private database space `data/users/<id>/dfs` (no rule change needed). Since Dec 2026 saved lineups past the first document's share are kept beside it in `dfs_p2`, `dfs_p3`, ... or `dfs_p2b`, `dfs_p3b`, ...: see "Up to 150 lineups and the simple builder" |

## How the estimates are made
- **Projection** (model `dfs-usage-v2`). Every stat a fantasy score is made of has its own ridge model per position
  group, built only from a player's earlier games (recent and longer-run usage, shares of the team's targets and
  carries, efficiency), the game line (also multiplied by his own usage: a good game helps a busy player more), the
  share of the ball held by teammates who are out, and what the opposing defense has allowed to his position
  relative to what those players usually score. Touchdowns for runners and receivers use the
  app's existing touchdown model where it rates the player. The page converts the stat line into DraftKings or
  FanDuel points with that site's scoring.
- **Floor and ceiling** are the 15th and 85th percentile of what past players projected in the same range actually
  scored (2023-2025), per position and site.
- **Simulation.** Three separate sets of simulated slates: 600 to build candidate lineups, 1,000 to choose among
  them, 1,500 fresh ones to report on, so no number shown was used to make the choice. Players in one game move
  together the way they did in past seasons (quarterback with his receivers, a defense against the offense it faces).
- **The assumed field** is 150 other lineups built from the same projections, each with its own opinion of every
  player and its own short list, so its most popular player is in about a third of lineups (as in real large
  contests) and not in all of them. It ignores your locks. It is still an assumption: there is no ownership data.
- **Aggressive** lineups are the ones that most often reach the top slice of that field, judged on what each adds to
  the set; **balanced** lineups most often beat its cash line; **highest ceiling** lineups have the best
  85th-percentile total. Tested on fresh slates (docs/DFS_RESEARCH_LOG.md, run 1b), the three differ only a little on
  a multi-game slate and clearly on a single game. The rates rank lineups against each other; they are not real odds.
- **Stack rule (optional, multi-game slates).** Aggressive and highest-ceiling lineups can be required to pair the
  quarterback with one or two of his pass catchers, with or without a player from the other team. Off by default: in
  our simulated tests one teammate changed nothing and two cost projection without a clear gain. Since Dec 7 it is also a
  choice in the automatic build (see "Stack rule in the automatic build" below).
- **Overlap and exposure limits** are kept by building strong lineups for each later spot (defaults: two lineups
  share at most 6 of 9 players and a player is in at most 4 of 5; single game 4 of 6 with no exposure cap).
- **Value play** = cheaper than most at the position AND a real projected role AND a ceiling that is high for the
  price. A low salary alone never qualifies.

## Game scripts and the single-game rules (added Dec 3 2026)
- **Game scripts** is a third choice under "How to build". You say how a game goes: the home team controls it
  (wins by 10 or more), the away team controls it, a shootout (closer than 10, 51+ points), a low-scoring game
  (closer than 10, 37 or fewer), or *spread the lineups across the scripts*. Projections in that game are multiplied
  by the lift measured for each role under that script (every regular-season game 2021-2026; the table is on the
  page). With "spread", lineup 1 is the builder's best with no script and each other lineup is the highest-projected
  lineup if one script happens; every lineup is labeled with its script and the label is kept when you save it.
- Floors, ceilings and finish rates of script lineups are measured like every other lineup's, on simulated slates
  from the unadjusted projections. "If that happens" is the lineup's projection with the script's lifts applied.
- What was tested: on 1,538 past games as single-game slates (stand-in salaries) the best of five script lineups
  beat the best of five lineups built around the five best captains by 3.4 points. Against this builder's usual five
  on Week 12's 11 real single-game slates the two were level. Nobody knows the script beforehand; this is a tool for
  a game you have a view on. On slates with several games, spreading across scripts is untested.
- **Single-game rules.** *At most one running back from each team* is on unless you switch it off (979 past lineups
  with two backs from one team: the one-back version scored 1.2 more real points). *No defense when the captain is
  the other team's quarterback* is off unless you switch it on (it cost 1.4 real points in 431 past lineups).
  Players you lock are never dropped for either rule.

## Stack numbers, players back from missed games, the score rule (added Dec 3 2026, run 14)

- **Stack numbers.** The text under "Stack rule" shows what stacks did on real results (`STACK_MEASURED` in
  `artifact/dfs.js`): the share of matched lineups reaching the top 1% with no stack, quarterback + 1, + 2, and each
  with an opponent, plus what a forced rule cost in projection on four test slates. The builder does not use these
  numbers; the default still lets it decide.
- **Back from missed games.** The refresh marks a running back, receiver or tight end who averaged 8+ DraftKings
  points over his last four games and has sat out his team's finished games since (`missed_games()` in
  `refresh/dfs.py`; field `miss: {n, last, avg}` on the player in `data/dfs.json`). The page flags him ("has not
  played since Week N") and lists such players on the slate step with the measured numbers (`BACK`). It is a flag
  only: no projection is reduced.
- **The score rule** (`DIVERSITY`, `scoreRuleFits`, `scoreRuleOn`, `settings.scoreRule`). A choice, off by default,
  in "I'll set goal and risk": for five tournament lineups on a multi-game slate with at least three aggressive, the
  simulated scores of any two lineups may correlate at most 0.65, in place of the two fixed limits. It was ahead of
  the limits on simulated Week 12 slates and level on the Week 13 main slate, so it is not the default. It is not
  offered, and not applied, when a player is locked into every lineup ("build around") or in a style build: it
  was never tested with either. Every built
  set now reports how alike its lineups are (`result.diversity`: average shared players, average score correlation,
  which rule applied).
- **The archive** keeps DraftKings' season average with each salary row written from now on (`dk_avg`, the seventh
  column of a slate's `players`).

## Learning from results, injuries and quarterbacks (added Dec 3 2026)

**Learning from results** (bottom of the DFS tab; `LEARN`, `weeklyCheck`, `learnVerdict`, `winnerCompare` in
`artifact/dfs.js`).
- *The weekly check* is run by the person, in the page: it loads `data/dfs_archive.json`, rebuilds three alternative
  single-game settings on every finished single-game slate of the week (four seeds each) and scores every lineup
  with the real points. The week's numbers are stored in the person's private document (`data/users/<id>/dfs`,
  under `learn.weeks`).
- *The rule:* a change is proposed only with six weeks on record, five of the last six better on average, and the
  90% range of those weeks pooled above zero (at least eight slates). Tested on 2021-2026: it took up a real
  3-point improvement at 90% of weeks and never took up the two settings that hurt; a 1-point edge is mostly too
  small for it to see. The app never applies a proposal itself. Applying sets that person's default on single-game
  slates (`learn.applied`) and can be undone.
- *Recorded winners* are a yardstick: the entered lineup is checked against the slate's rules and compared with the
  best possible lineup (`bestShowdown`, an exact search) and the usual five. Nothing is ever set from a winner.

**Injury report.** `data/dfs.json` carries `inj_week`, the week of the injury report its statuses come from. Only
when that is the slate's own week does the page act: Out and Doubtful players leave the pool (`outBy: "report"`),
Questionable running backs, receivers and tight ends count at 70% (`INJ.questionable`; switch on the slate step;
never applied to numbers from an uploaded file or to quarterbacks). A status from last week's report is shown with
its week and changes nothing. A file without `inj_week` behaves as before. Teams give game statuses on Friday
afternoon (Saturday for a Monday game), so a report for the slate's week can still name nobody: the line on the
slate step says so, and always counts the players the site's own salary-list marks leave out or mark
questionable (those are flagged, not discounted).

**Quarterbacks.** The page withdraws an app projection from any quarterback with a dearer teammate on the salary
file (equal prices name no starter). `qb_starter_source` in `data/dfs.json` says "DraftKings salaries" only when
DraftKings' starter is the one projected; otherwise it says why he was passed over.

## Contest finder (added Dec 2 2026)
- **Filters:** entry fee range (preset chips: $5 or less, $6 to $25, $26 to $100, $101 to $500, over $500, or your own
  from/to), type (cash games = double-ups, 50/50s, head-to-heads; tournaments = the rest), and "takes all my lineups"
  (entry limit at least the number you are building). The house cut is 1 - prize pool / (fee x field), from the lobby list.
- **Ranking for built lineups** (`DFS.contestFit`): after a build, every imported contest on the slate is scored for those
  lineups on the same 1,500 report slates and assumed field the lineup numbers use. For each contest: how many of the
  lineups it takes (entry limit minus the entries your uploaded entries file already has there), the best ones for it,
  how often at least one reaches its paid places and its top slice, and the prize money it would pay them per $1 of
  entry fees against the assumed field (the contest's payout shape, or the typical one for its structure, scaled so a
  random entrant gets back what the contest really pays out). "Fit" is that number with the best contest in the list at
  100. A finish between two field lineups is spread evenly over that band of a large field, so beating all 150 assumed
  lineups is not counted as first place in a 100,000-entry contest. The assumed field is weaker than a real one and
  rewards tournaments more than cash games, so Fit compares contests; it is not a return.
- "Best contests for these lineups" (top three in your fee range and type) sits above the built lineups. Picking one there
  keeps the lineups on screen and says they were built for the earlier contest until you rebuild.
- **Import:** `pick_contests` in `refresh/dfs.py` keeps each slate's 40 biggest prize pools plus the 12 biggest of every
  fee band and the 15 biggest cash games (Dec 2; before that only the 40 biggest, so the Main slate had no cash games).
- Tests: `tests/dfs.test.js` "choosing a contest", `tests/test_dfs.py` "the 40 biggest prize pools plus ...".

## The weekly archive and grading (added Nov 30 2026)
DraftKings replaces its slates every week and the refresh replaces the projections, so nothing was left to check a
week against afterwards. `data/dfs_archive.json` now keeps:
- **Salaries:** every imported slate as last seen before it locked (name, position, team, salary, status; the duplicate
  captain rows of a Showdown are dropped), with the five biggest contests' fee, size and entries.
- **Projections:** what each player carried into his game, per site: projection, floor and ceiling. A game's numbers are
  rewritten on every refresh until kickoff and never after. A game first seen after kickoff is kept once and marked
  *late* (Week 12, when the archive started, is mostly late).
- **Results:** what every player scored (official nflverse weekly stats and final scores, the app's copy of each
  site's scoring), and how the kept projections did. A week is graded again on each refresh for ten days (late games,
  stat corrections), then left alone.

Safety: both steps only extend an archive file that is on hand. A refresh that did not fetch the published
`data/dfs_archive.json` writes nothing, so it cannot replace the archive with a shorter one.
The first graded week (Week 12, 11 of 16 games, all late): 198 players, typical miss 5.0 points, correlation 0.69,
13% above the ceiling and 13% below the floor. That is one week; the research log tracks it week by week.
The grading was checked against DraftKings' own scoring: the Week 12 Millionaire winner DraftKings published at
217.65 points comes to 217.64 with the app's numbers (`research/dfs_winner_check.js`).

## What was tested (projection only, on past seasons)
Walk-forward: each season projected by models fitted on earlier seasons. 2026 (Weeks 1-12) was never used for fitting.

| | 2023-2025 | 2026 |
|---|---|---|
| Player-games | 18,652 | 3,816 |
| Correlation of projection with DraftKings points | 0.636 | 0.640 |
| Typical miss (points) | 4.63 | 4.78 |
| Error removed vs the player's own 10-game average | 7.2% | 5.4% |
| Results above the ceiling (target 15%) | 15.0% | 15.9% |
| Results below the floor (target 15%; a floor of 0 cannot be undershot) | 11.3% | 11.8% |

Kicker estimates are weak (correlation 0.19, then 0.00 in 2026) and are flagged in the app. Defense estimates are
modest (0.31-0.33).
**One kicker per team (Dec 4 2026).** The refresh used to project every kicker whose latest game was for a team, so in
the Week 13 Chiefs at Rams Showdown an inactive Harrison Butker and the Rams' backup Joshua Karty were projected beside
Justin Tucker and Brandon McManus, and the builder put Butker (0 points) in all five lineups. Now `kicker_starters` in
`refresh/dfs.py` picks one kicker per team: the newest nflverse depth chart's top place kicker who is not inactive or on
reserve on the week's roster, else the only active kicker on the roster, else whoever kicked for the team most
recently. A kicker new to the team gets the team's recent kicking as the estimate (flagged). The others are listed in
`no_projection` as "not the kicker this week", so the page shows why and the builder never picks them. Rerun on Week
13 with the public data: Tucker and McManus projected, Butker and Karty not; the builder's five scored 52.6 to 75.0
instead of 42.2 to 65.0 (one game, hindsight).
**Not tested:** anything against real DFS contests. No historical salaries, ownership or contest results were available,
so no claim is made that these lineups win or cash. From Week 12 2026 the app keeps its own salaries, projections and
results each week (above), which makes a test on real slates possible as weeks accumulate; contest results and
ownership stay unavailable.

## Platform rules and where each was checked
| Rule | Source |
|---|---|
| DraftKings Classic: 9 players, $50,000; slots QB, RB, RB, WR, WR, WR, TE, FLEX, DST | DraftKings lobby data and salary file, read Nov 29 2026 |
| DraftKings Showdown: one game, $50,000; captain has his own ID and 1.5x salary; kickers and defenses in the pool | DraftKings lobby data and salary file, Nov 29 2026 |
| Showdown: 1 captain + 5 FLEX, 1.5x points, one player from each team; Classic: players from 2+ games; late swap | DFS guides (ESPN, Fantasy Alarm, Stokastic, RotoGrinders): not in the files |
| FanDuel: $60,000, at most 4 per team, half point per catch, yardage bonuses | FanDuel pages read through web search (FanDuel is blocked from this app's servers) |
| FanDuel single game: MVP 1.5x points and (since 2025) 1.5x salary, five other spots, kickers | FanDuel Research articles via search. The screen lets you correct both settings: this format has changed before |
| FanDuel late swap | Depends on the contest: a per-contest switch, never assumed |
| Entry limits, fee, field size | DraftKings lobby list when imported; otherwise typed in |

FanDuel roster slots are also read from your uploaded template header, and the export writes that same header back.

## Not available, and what the app does instead
- **FanDuel automatic import:** no public feed. Upload the player list.
- **DraftKings payout tables:** DraftKings' `api.` host refuses cloud access. Paste the table or use the assumed shape
  (shown on the screen).
- **Projected ownership and duplication:** no free reliable source. Shown as unavailable unless your uploaded file has
  an ownership column; duplication is never estimated.
- **Routes run:** not published during the season.
- **Entering or editing lineups on a site:** the app never logs in. It produces files and shows manual steps.
  DraftKings' upload page works on a computer, not a phone.
- **Alerts:** in the app only, from the salary file's status column and the app's injury data (hourly at best on game
  days). No push notifications.
- **DraftKings FLEX trick on late swap:** the builder already puts the latest-kickoff eligible player in FLEX; a late
  swap does not move players between spots.

## Keeping it fresh
- Published with the page: `src/refresh/dfs.py.txt`, `src/refresh/dfs_model.json.txt`, `data/dfs.json`,
  `data/dfs_dk.json`, `data/dfs_archive.json`, `data/dfs_results.json`.
- Every refresh must fetch the published `data/dfs_archive.json` before building and publish it again afterwards
  with `data/dfs_results.json` (the runbook says so; the scheduled tasks' own file lists should name it too).
- The hourly game-window refresh fetches the two source files, rebuilds the projections and the DraftKings import and
  publishes both data files (task updated Nov 29).
- The hourly task runs the full refresh from three hours before each kickoff (task updated Nov 29), so the
  projections, statuses and the archive's pre-kickoff numbers include the morning's injury news and inactive lists.
  Earlier in the day it only refreshes prices.
- The Tuesday/Friday full refresh does the same (task updated Nov 29, first run with it Tue Dec 1), so a new week's
  projections and DraftKings slates appear on Tuesday morning.
- Since Dec 3 2026 that refresh also runs on Saturday at 8:40 AM ET (the owner's decision), so Friday afternoon's
  game statuses (Out, Doubtful, Questionable) reach the app before Sunday morning. It uses no extra price-feed
  requests: the price step only contacts the feed when a kickoff slot is due.
The cloud environment allows `www.draftkings.com` and `api.draftkings.com` (approved Nov 29).

**Build styles (Dec 4 2026, test copy).** A fourth way to build in step 3, at the owner's request: named styles with
three switches each, the same style for every lineup or one per lineup (`DFS.STYLES`, `DFS.styleSpecs`, default mix
`DFS.styleMix`: 5 lineups = 2 Safe, 2 Upside, 1 All in). Switches: **ceiling** (players ranked by their 85th
percentile, i.e. lineup goal "ceiling"; off = "balanced" for Safe, "aggressive" otherwise), **spread** (a different
captain in each lineup on Showdown, never a kicker or defense; a different quarterback on Classic), **cstack** (Showdown:
a receiver or tight end captain with his own quarterback in the flex; Classic: quarterback + 2 of his pass catchers).
Safe = none on, risk 0.3; Upside = ceiling + spread, risk 0.6; All in = all three, risk 0.9. `generate()` takes
`settings.specs` (one per lineup): Showdown builds extra candidates for the top 12 captains by ceiling and for receiver
captains paired with their quarterback, and builds new ones for each spot as the set is chosen; a rule that no
lineup can meet is loosened and named in the warnings. No style uses ownership (the app has none without an uploaded
file). Each lineup card now lists why each player is in it (`DFS.lineupWhy`: projection and ceiling, captain at 1.5x,
and his role: captain rank, stack, quarterback's receivers, bring-back, carries and targets, value). Tried on KC @ LAR
(Dec 3) and the Dec 6 main slate: All in gave 5 different receiver captains each with his quarterback; on Classic 5
different quarterbacks, each with 2 pass catchers. Not tested against real contest results: styles shape the build,
they are not chances of winning.

**Up to 20 lineups (Dec 6 2026, test copy; raised to 150 on Dec 21 2026, see the last section).** At the owner's request the builder makes 1 to 20 lineups in one build
(`MAX_LINEUPS`), in every way of building: automatic, set it yourself, build styles and game scripts. Nothing else about how a
set is chosen changed: two lineups still share at most 6 of 9 (Classic) or 4 of 6 (single game) unless no lineup fits, and the
exposure and stack limits scale with the number of lineups as before. Spread lineups (Upside and All in) give each lineup a new
captain or quarterback, but only about 10 captains (Showdown) or 8 quarterbacks (Classic) are worth building around, so past that
many spread lineups each one may lead `spreadLimit(n)` of them (2 for 11 to 20 single-game lineups); with 5 lineups nothing changed.
Spreading over one game's scripts still makes 5 lineups at most. Checked on Week 14 (Dec 6) slates: 20 Showdown All in lineups,
no warning, any two sharing at most 4 of 6; 20 Classic lineups (8 Safe, 8 Upside, 4 All in) sharing 3.3 players on average and
6 at most, built in about 5 seconds (automatic, which tries five setups, about 18). With more than 8 lineups the page shows the
most any two share instead of the table of every pair. Test: `tests/dfs.test.js` "up to 20 lineups".


## Bad weather cut (Dec 6 2026, Derek's rules)
An open-air game is flagged when its forecast at kickoff has wind of 15 mph or more, or steady rain or snow: a 70%+
chance of precipitation, or a forecast that says moderate or heavy rain or snow. Snow counts the same as rain.
Quarterbacks, receivers, tight ends and kickers there are counted at 85%, or 75% when the game is both windy and wet
(not stacked to 72%). Running backs there are counted at 110% (Derek's call that teams run more), and defenses at 105% (Derek's
choice after a Dec 6 test: defenses in those games scored about 7% over projection in 2023-2026, nearly all of it in
2023, and a 10% boost made the typical miss bigger). Domes and retractable-roof games are left alone. Tests on 2023-2026 open-air games with 15+ mph wind or rain (actual weather,
not the forecast) found QBs about 8%, WRs about 10%, TEs about 5% and RBs about 3% under the app's projections, so the
RB boost goes against that history; Derek chose it knowing this. The forecast is the one the refresh stores in
data/dfs.json games[].weather (NWS hourly at kickoff). The DFS tab lists each flagged game with its reason (wind, rain,
snow or both), who was cut and which running backs went up, and one switch that turns all of it off. Flags read like
"High wind (16.8 mph) and rain (99% chance) forecast at kickoff: counted at 75% (Y before)". The weekly archive keeps
the changed projection (refresh/dfs.py wind_keep), so the results page grades what the page showed.
Code: artifact/dfs.js WIND and buildPool, ui/src/dfs.jsx WindLine, research/patch_wind.py (applied to the bundle).

## Ownership limit (Dec 7 2026, Derek's "Medium" pick, test copy)

A switch in step 3, off by default, Classic only: each lineup holds at most 1 player over 20% projected ownership and a
total ownership below the field's usual total (the sum over players of ownership squared: what a random field lineup
holds on average). Ownership comes only from the ownership column of an uploaded projection file; players with none
count 0. With no such file the switch is greyed out and the builder builds as before (the engine also warns if asked).
Half the candidates are built with all but one random popular player left out, so the limit is met by strong lineups;
if nothing inside it fits the locks, that lineup is built without it and a warning names it. Each lineup card shows
its total ownership. Look-back on Dec 6's 11-game Main (real % drafted from his screenshots standing in for a file,
80 lineups each): average real score 91 off vs 83 on; best known score 132.9 off vs 116.3 on; best possible
(unknown afternoon players at a 20.5 cap) 153 off vs 163 on; with the top-3 totals switch too, best known 145.6 and
best possible 166. One slate: no verdict.

## Editing built lineups (Dec 7 2026, his ask, test copy)

Under each built lineup, "Edit this lineup" opens one list per spot: every player who fits that spot (right position,
not already in the lineup, not listed out), best projection first, with the salary left after the swap; players over
the cap are greyed out. `swapPlayer` checks the cap, positions, team limits and games and refuses a swap that breaks
one, naming the rule. Salary, projection, stack, ownership and reasons are worked out again at once; the build's
simulated floors, ceilings and finish rates no longer apply, so a note offers "Score the set again", which measures
every lineup in the set together with `checkLineups` (the own-lineup checker's scoring). "Undo my changes" restores
the built lineup. Edited lineups are saved, downloaded and filled into an entries file like built ones. Classic and
Showdown (a new captain pays the captain's salary).

## Rival lineups from ownership, leverage, Showdown duplicates (Dec 7 2026, his "Test rival lineups", live Dec 7)
- Switch "Rival lineups from my ownership file" (off by default; needs a projection file with an ownership column). The
  assumed field is then built to match that ownership: each rival lineup is a best lineup for the projections with
  noise plus a weight per player; after every 25 lineups each weight moves toward the file's ownership. The first 100
  lineups only tune the weights. Classic: 150 rivals, no two the same. Showdown: 400 rivals, duplicates kept.
- The field note says how far each player's share of the field is from the file on average.
- Leverage (whenever the file has ownership): each player's share of your lineups minus that player's ownership, biggest gaps first.
- Showdown duplicates (switch on): how often each lineup showed up among the 400 rivals, scaled to the contest's size.
  Not seen = probably fewer than contest size / 400. An estimate from the file's ownership, nothing more.
- Tested on one slate (Week 14 Flea Flicker main, real % drafted from his screenshots standing in for a file, 42
  players with ownership): field shares within about 2 points of ownership; 80 lineups averaged 91 with and without it;
  best possible 156 with it vs 153 without (aggressive), same for ceiling lineups. With the ownership limit too: avg 83.

## Prop lines in projections (Dec 7 2026, his "Actually 1"; live Dec 7 on his yes; switch on by default from Dec 7 on his "On for everyone" after the Weeks 1-13 test: miss 5.60 to 5.54, better in 10 of 13 weeks)
- A switch on the DFS page, on by default (users can turn it off): "Prop lines in projections". On, every player with this week's FanDuel or
  DraftKings prop lines (bets.json `props`: receiving and rushing yards, catches, passing yards and TDs) and anytime TD
  prices (odds_feed.json) is counted half the market's number, half the app's own (artifact/dfs.js PROPS, propsIndex,
  propBlend). A line becomes the average that gives the no-margin chance of the Over (gamma for yards, Poisson for
  counts); TDs = -ln(1 - anytime chance), split rushing/receiving as the app splits them, not for QBs. Stats with no
  line keep the app's own number. Floor and ceiling follow the new projection; injury and weather rules apply after.
  Only the app's own projection changes; your file's numbers are used as they are. Lines from another week are ignored.
- Why 50%: research/props_blend.py. Week 12 (68 players): typical miss 5.39 -> 5.23, RMSE 8.12 -> 7.94, correlation
  .622 -> .641. Week 13 (181): typical miss 4.98 -> 4.98, RMSE 7.12 -> 6.98, correlation .570 -> .589. 100% market was
  best in Week 12 but worse on typical miss in Week 13, so half. TEs got a little worse both weeks (small samples).
- Builder (research/props_blend_showdowns.js, 22 Showdowns): average lineup 68.1% -> 69.2% of the best possible, top
  lineup 85.1% -> 85.9%, better in 14 of 22. Two weeks only; check again as weeks are added.

## Hidden value picks (Dec 7 2026, live Dec 7 on his yes)
`DFS.hiddenValue(pool, model, rules, {sims, tiers, w, minP4})` simulates the slate (1,000 / 2,500 / 5,000 sims in the app),
solves the best lineup in each sim and counts each player's share of those best lineups (captain counted). Per player:
average, median, 90th percentile, 90th percentile per $1K, chances of 2x to 6x salary value, ownership and leverage
(share minus ownership) only when his file has ownership. Stability: the biggest share change between the first half of
the sims and all of them (Classic main: 0.032 at 1,000 sims, 0.014 at 2,500; Showdown about 0.14 s per 1,000 sims).
The list keeps players under the top tier limit (default 15%) who are not out, not kickers, have at least a 5% chance of
4x value, and, where the app's usage data exists, a real role. Tiers (his spec, editable): Deep Sleeper under 2%,
High-Risk Sleeper 2-5%, Contrarian Value 5-10%, Underutilized Value 10-15%.
Backtest (`research/hidden_value.js` + `.py`, 23 final archived Showdowns, 516 player rows, 1,000 sims): base 4x hit
rate 3.8%; among players under 15% share, a 4x chance of 5%+ hit 4x 7.3% of the time (96) vs 1.4% below it (72).
Top 3 per slate by score: 90th percentile per $1K alone 1.46 points per $1K; plus 0.5 x share 1.49 (wk12 1.40, wk13 1.56)
vs 1.19 for the whole candidate pool (0.90 / 1.49); 4x chance alone 1.29; share alone unstable (1.05 / 1.82). Chosen
weights: ceiling per $1K 1, share 0.5, 4x chance 0, ownership 0 (no past ownership files to test it on). Small sample
(60 picks, Showdowns only; Classic can't be replayed from the archive). Mean points per $1K favors $200-$1,000 players; on total points over total salary the
chosen score is 1.40 vs 1.13 (1.22 vs 1.09 without sub-$1,000 players), and 47% of its picks scored 0 (51% for the pool).
The app shows the total-over-total figures. Not yet tested on slates outside these two weeks.

## Fuller percentiles (Dec 7 2026, live Dec 7 on his yes)
`DFS.pctiles(p)` reads each player's existing outcome curve (dfs_model.json dist, PROBS) and returns the 10th, 15th,
25th, 50th, 75th, 85th, 90th, 95th and 99th. Floor and ceiling stay the 15th and 85th. The player list shows median,
middle half (25th-75th), 90th and 95th; lineup sims (evaluate metrics) add p25, p75 and p90 to p15/p50/p85/p95 and the
lineup cards show them. With his file as the source, floor/ceiling are his and the other percentiles are the app's
curve at his projection (labelled). Check (`research/percentiles_check.js` + `.py`, Weeks 12-13, 613 DK players who
played): share scoring under each percentile 25th 23%, 50th 48%, 75th 74%, 90th 89%, 95th 95% (1st: 6%, too many zero or
negative games). Middle half held 54% (wk12) and 55% (wk13); 10th-90th held 83% both weeks. Week 13 ran high (41% under
median). Model trained through Week 12, so Week 13 is the out-of-sample week. Median as a point estimate: miss 4.43 vs
4.66 for the mean in wk12, 4.75 vs 4.67 in wk13: not better, so projections stay the mean.
Confidence rating: tried a High/Medium/Low rating from injury, thin history (<6 games), new team, role change and
returning-from-absence flags on Week 13 (pregame dfs.json Dec 6, 205 players). High missed the 10th-90th range 19%,
Medium 16%, Low 0% of 4, with typical miss 4.76 / 5.66 / 2.66: no signal, so not added. Flags still show as chips.

## Stack rule in the automatic build (Dec 7 2026, his "Build stacking rules"; test copy)
Before, the stack rule was only in the manual build and an automatic pick reset it to none. Now "Stack rule (Classic):
quarterback with his pass catchers" sits under the ownership field in both the automatic and manual builds: Let the
builder decide (default), QB + 1, QB + 2, QB + 1 and an opponent, QB + 2 and an opponent. It applies to the aggressive
and highest-ceiling lineups on Classic, not to balanced lineups, not when build styles are chosen, and never on Showdown.
Replay (`research/stack_replay.js`, numbers kept as `STACK_REPLAY` in artifact/dfs.js): 7 past Classic slates (Week 12
Main, Early, Sun-Mon, Afternoon; Week 13 Main = Flea Flicker, Early, Afternoon), the app's pregame projections from the
archive, automatic tournament build, 20 lineups x 3 seeds = 420 lineups per rule, scored with real DraftKings points.
Average lineup / best of 20 as share of the best possible lineup / share of lineups at 65%+ of the best possible:
none 120.9 / 66.8% / 9.3%; QB + 1 119.7 / 65.5% / 9.8%; QB + 2 118.0 / 66.2% / 11.0%; QB + 1 and opponent 118.9 /
65.1% / 9.3%; QB + 2 and opponent 118.7 / 66.0% / 9.8%. Flea Flicker alone: best possible 261.6, builder 109.9 average
and 135.6 best, every rule lower. Without a rule the builder already stacks: QB + 1 or more in 67% of lineups, + 2 in
15%, an opponent in 60%. No rule clearly ahead (QB + 2 puts a few more lineups near the top but lowers the average), so
the default stays Let the builder decide, as on Dec 3.
Showdown (`research/stack_replay_showdown.js`, 24 past Showdowns): forcing the captain's quarterback in gave an average
of 66.0% of the best possible vs 67.3%, and 12.9% of lineups within 80% vs 14.6%. Nothing new for Showdown; the All in
style keeps its captain-stack option.


## Contest step crash with prop lines on (Dec 7 2026, found after his "The app isn't working")
With the prop lines switch on, choosing a slate or contest crashed the DFS tab: the slate step read a `bets` value it
was never given (`ReferenceError: bets is not defined`), so the page broke as soon as prop lines were on. It stayed
hidden while the switch was off by default and showed the moment the default flipped on (live V227). Live was put
back to V226 (switch off by default) at 8:52 AM ET. Fix on the test copy: the slate step reads the loaded prop lines
from the store (`S.bets`). Checked by rendering the whole DFS tab with the live data for both of Monday's slates and
three contests each, switch on and off: no error.

## Missed games and one lineup per contest (Dec 7 2026, his "Fix both"; test copy only)

Found when we compared the builder with his three DAL @ SEA lineups: it built one lineup for all three single-entry contests and used Emanuel Wilson, who had not played since Week 7.

**Missed recent games (buildPool, switch "dfs-missout", on by default).** A player whose refresh record says he missed his team's recent games (`miss`, set only for players with a last-4 average of 8+) and who is not on this week's injury report is left out (`outBy: "missed"`), when the report is this week's and DraftKings has no Questionable tag on him. The switch keeps him in with a note. Evidence (research/miss*.py, `MISSED`): 93 such player-weeks in Weeks 1 to 13 of 2026 played 27% of the time and scored 3.2 on average against a usual 10.0; leaving them out cut the projection miss from 9.1 to 3.2 per player. Replay on the 4 past Showdowns with such a player: a wash (one, a traded player, played and scored 19). Cheaper players who missed games are not flagged by the refresh; changing that is a refresh change, not made.

**One lineup for each of my contests (mode "multi", `buildForContests`).** Pick 2 to 6 tournaments on the slate (single-entry ones of 500+ entries at $25 or less are picked at first). The builder makes 3 candidates per contest with spread captains, judges every candidate in every picked contest on 2,000 simulated slates with that contest's field and prizes, and gives each contest the one that pays back most there, with at most 3 shared players (5 in Classic) and a different captain (QB) in each. Lineups he already saved on the game's other contests (`keepApart`) are kept apart: none of their captains, at most the same shared-player limit (loosened one player at a time if too few candidates are left, with a warning). Each lineup carries `forContest` and is saved under its contest; the entries file puts each in an entry of its own contest.
Test (24 past Showdowns, three contest sizes, real points): best of the three lineups 72.7% of the best possible (each contest built alone) vs 77.3%; slates with a lineup at 85%+ of best possible 3 vs 5; the average lineup fell 69.9% to 66.8%. Built alone, the three contests got the same lineup on 15 of 24 slates.

## Your contests tonight (Dec 7)

One place to build for every contest on a slate. In the four-page layout it is on the Build page, between the Slate and Contest steps (`ui/src/tonight.jsx`).

- **Adding contests:** upload the DraftKings entries file (matched to the lobby list by contest id, else by fee, name words and field size), read a screenshot of the Upcoming list, or tick contests from the lobby list.
- **Risk per contest (`contestRisk`):** reads the first-place share from a read or typed payout table, else "$X to 1st" in the name, else field size. Safer when first place is 11% of the prizes or less; bold when the field is 20,000+, or first place is 15%+ (20%+ with 1,000+ entries). The card says why, and says when the payout was not read.
- **Single-entry contests:** `buildForContests` with `allowOne`, kept apart from lineups saved on the slate's other contests. Bolder / Safer (`shiftPick`) swaps in another candidate with a higher 85th (or 15th) percentile, always with a different captain; the shared-player limit loosens one player at a time (up to two past the plan's) and the message says so.
- **Multi-entry Showdown (`gppBuild`):** one lineup per game script (`gppTemplates`: each side passing shootout, each side controls, close low-scoring game), each with its own captain, chalk captains avoided (`chalkCaptains`, top two by default), salary left unused (default $500), at most 3 shared players and nobody in more than 60% of lineups. Too few lineups: the limits loosen by one before it settles for fewer, with a warning.
- **Tonight's sheet:** lock and confirm-by times (90 minutes before lock), a checklist (`checkList`: questionable, back from missed games, flagged, role shrinking, cheap backups), one DraftKings upload file for every lineup, Save all, Fill my entries file, Copy the list.
- **More settings:** top games, ownership limits, stacking, single-game rules and the player pool sit behind one button in the Build lineups step (step 4 in the four-page layout).
- No duplicate estimate without an ownership file. Top-1% rates are from simulated slates against an assumed field.
- Also fixed: a hook below the loading return in the DFS view (React error 310 when DFS data arrived after the first render).

## Missed-games rule narrowed (Dec 7, for the merge)
The Dec 3 rule was "flag only: no projection is reduced". V231 changed the default to leave out anyone who missed their team's last game or more and was not on that week's injury report. For the merge this is narrowed: only players with no snaps in their team's last 2+ games are left out (61 player-weeks in 2026 Weeks 1-13, 20% played; miss 10.1 -> 2.4 points). One missed game is flagged with no number applied (32 player-weeks, 41% played), so a star with a single absence stays in. Scripts: research/missed_games/.

## The layout and the Dec 7 features in one page (merge, Dec 7 2026; live as Version 232)
The four-page layout (commit c23b609, live for 49 minutes as Version 230) and the other session's work of the same day
(Version 231, built on the older one-page layout, plus its three later changes) were merged by hand: base 84a7f98,
the layout on one side, the other session's saved source (`src-tonight` in the test copy) on the other.
- **Taken as the other session wrote them:** `artifact/dfs.js`, `tests/dfs.test.js`, `ui/src/store.js`,
  `ui/src/tonight.jsx`, `research/missed_games/`, `research/multi_contest/`, `research/top_totals.py`,
  `research/stack_replay.js`, `research/stack_replay_showdown.js`. No number, rule or default in them was changed.
- **Kept from the repository:** `docs/DFS_RESEARCH_LOG.md` (the other copy lacked 41 lines of this session's
  records), `ui/package-lock.json` (the pinned library versions), `ui/src/main.jsx`.
- **Merged by hand:** `ui/src/dfs.jsx` (11 places) and this guide.
- **Where each piece sits in the layout:**
  - "Your contests tonight": Build page, between Slate and Contest. Its sentence about building for one contest
    names "the Contest and Build steps" (the old page's step numbers no longer fit).
  - Missed games: one line among the slate step's adjustments, with the switch on the line and the names of the
    players left out on the line itself (leaving a player out is the one adjustment that costs a lineup if he
    plays). The measurements and the "back from missed games" list are behind "Details".
  - Stack rule: under "More settings" in the Build lineups step, for the automatic build and "I'll set goal and
    risk" on Classic slates; counted in "More settings (n changed)". Its measurements are behind "What stacks did
    on real results".
  - "One lineup for each of my contests": a choice under "How to build"; its long test note is behind "How this
    works and how it was tested". The Build button and the Build bar say "one for each contest".
  - Step numbers follow the layout: lineups are step 5.
- **One fault fixed on the way (it is in Version 231 as published):** right after choosing "One lineup for each of
  my contests" the list showed its first picks but the Build button said "Build 0 lineups" and was switched off
  until a box was ticked, because the first picks were set inside the list, one render after the button had counted
  them. They are now set before the button counts them, once per slate (`U.multiSeen`): another slate gets its own
  first picks (before, it showed none), and going back keeps what was ticked. On a slate with fewer than two
  tournaments the choice falls back to the automatic build.
- **Known rough edge, left as is:** while a plan is on screen in "Your contests tonight", the Build bar at the
  bottom still offers the single-contest build ("Build 5"). It is labelled and nothing is saved or entered by it.
- **Checks:** `research/experiments/browser_merge_dec7_check.js` (38 checks: placement, single-entry and
  multi-entry builds, Bolder and Safer, widths 320 to 1440 px, control names and sizes, saving with no sign-in, the
  multi-contest build, the stack rule, the missed-games line on the Week 12 test data). `browser_ux_dec7_check.js`
  now allows "Your contests tonight" in the Build page order; `browser_run14_check.js` expects the narrowed
  missed-games rule (two or more games: left out; one game: flag only).

## Game line moves (Dec 7 2026, queue entry 2 from the building session; live as Version 233)
The building session's notes are kept as written in `research/line_moves/NOTES.md`. In short:
- **What it does.** When a game's total or spread differs from the line the projections were made with, that
  game's players are adjusted (`artifact/line_moves.js`, `buildPool` option `lineAdj`, applied after the questionable
  cut and before the weather cut). Only the app's own projection changes; a number from an uploaded file is left alone.
- **Where the newer line comes from.** The odds feed (DraftKings first, same week, and only a line captured after
  `dfs.json` was made), behind the switch "Use newer lines from the odds feed", on by default; or a total or spread
  typed for a game, which is always applied and wins over the feed. Typed lines are not saved: a reload forgets them.
- **Rate per point** (the app model's own sensitivity, 2023-2026 player-games re-projected walk-forward), capped at
  75% to 125%: +1 point of total: QB +1.57%, WR +0.96%, TE +1.05%, RB +0.78%, K +0.06%, DST -1.77%. +1 point a team
  is favored by: RB +1.10%, QB +0.96%, WR +0.63%, TE +0.60%, K +1.03%, DST +2.57%.
- **On the page.** Build page, Slate step: one line "Game lines: ..." among the adjustments, after injuries and
  weather. "Lines" opens each game's line, the feed's newer line if any, and two fields. Each adjusted player gets a
  flag: "Line moved (total 51.5, SEA by 6.5 to total 47.5, SEA by 6.5, yours): counted at 94% (x before)".
- **What was measured (building session; `research/line_moves/line_moves.py`).** Actual over projected points by the
  team's implied total, 2023-2026: 0.97 at 17 or less up to 1.05-1.06 above 26, so the model, if anything, moves too
  little. Where opening lines were saved (2026 Weeks 11-12, DraftKings): 22 games moved a point or more, 456
  player-games, typical miss 4.86 points with the opening line against 4.84 with the closing line. That is a gain of
  0.02 points per player on two weeks: in the right direction, and too small to call proven.
- **Re-run at the merge** on this session's copy of the season data (one week older): the rates per point came out
  within 0.01 of the entry's, the implied-total table within 0.003, and the opening-against-closing check 5.11
  against 5.09 on 296 player-games (same direction, same size).
- **Open point (found at the merge, not changed).** The adjustment multiplies the number the page shows. For players
  with prop lines that number is already half sportsbook props (`PROPS.w`), and the props come from the same feed as
  a newer game line, so they already carry it. On DAL at SEA with a typed total 4 points lower, 15 of the 23 adjusted
  players had prop lines: the page moved them 4.0% on average, where moving only the app's own half would be 2.2%
  (0.24 points apart on average, 0.55 at most; 0.09 and 0.21 for a 1.5-point move). Which is closer to real results
  is not tested: the entry's research re-projects the model with no props. Script:
  `research/experiments/line_moves_props_overlap.js`.
- **Not graded.** The Results page grades the refresh's projections. A line adjustment is made on the page, like
  the prop-line blend, so it is not in the weekly archive.
- **Checks.** `tests/line_moves.test.js` (3); `research/experiments/browser_line_moves_check.js` (24: placement,
  typed total and spread with the entry's own numbers, the flag on the Players page, a build, widths 320 to 1440 px,
  control names and sizes, clearing, and the feed path on the real file shapes with one line changed on the way).
  The entry's own headless check was written for its sandbox's paths and is not in the repository.

## Player limits for a set of lineups (Dec 7 2026, queue entry 3 from the building session; live as Version 234)
The building session's notes are kept as written in `research/exposure/NOTES.md`. In short:
- **What it does.** A "Player limits" box in the Build lineups step (`ui/src/limits.jsx`), shown when building two or
  more lineups or one lineup for each contest. Three kinds of limit: the most lineups any one player is in, as a
  share of the set (10% to 90%); on a Showdown, the most lineups with the same captain; and limits for one player (a
  share, left out, never captain, or captain at most so many times). Nothing is set by default.
- **A share is counted against the set being built**, rounded down and never below 1: 40% is 4 of 10, 2 of 5, and
  1 of 2 or 3. In "Your contests tonight" the same limits are applied again to each multi-entry contest's lineups and
  to the single-entry lineups as one set, so 40% set for a 10-lineup build means no shared player between two
  single-entry lineups. The plan says which counts it used.
- **Never loosened.** The builder's own overlap and exposure limits loosen a step at a time when nothing fits; these
  do not. When no lineup fits them the build makes fewer lineups (or none, for one lineup per contest) and says the
  limits are why. A player locked into every lineup is not held to them, and a note says so.
- **In the builder** (`artifact/dfs.js`): `limitsFor`, `limitOf`, `cptLimitOf`, `limitsText`; `settings.limits` is
  honored by `generate` (so by the automatic, set-it-yourself and styles builds), `scriptBuild`,
  `buildForContests` and `gppBuild`; the solver takes `noCpt`. `zeroLimits` is defined and tested but nothing calls it.
- **Kept for the visit only**: while moving between pages, not across a reload. A player who is not on the slate in
  view is not counted.
- **What was measured (building session; `research/exposure/exposure_replay.js`).** 24 finished DraftKings Showdown
  slates rebuilt from the app's pregame projections and scored with real points. Best lineup as a share of the best
  possible / slates with a lineup at 85% or more / the app's simulated chance of any lineup in the top 1%:
  10 lineups, builder only 82.2% / 10 / 26.3%; 60% and captain at most 3: 83.4% / 9 / 22.4%; 40% and at most 2:
  81.6% / 8 / 16.1%; 30% and a different captain each: 80.5% / 8 / 12.9% (229 of 240 lineups made).
  20 lineups, builder only 88.2% / 16 / 41.8%; 60% and at most 5: 87.0% / 13 / 36.6%; 40% and at most 3:
  84.5% / 10 / 27.9%. Limits did not improve results on these slates: light ones cost little, tight ones cost more.
  It is a way to spread risk, not an edge, and the box's own note says so.
- **Re-run at the merge.** The replay on the same archive (`research/multi_contest/dfs_archive.json`) gave all seven
  cases exactly as in the entry's results file. On the live app's archive (23 finished Showdowns) every measure came
  out within 0.4 points and one slate.
- **Changed at the merge.**
  1. The box's note and the entry's files say the slates are from Weeks 12 to 14. The archive holds 11 from Week 12
     and 13 from Week 13 and none later, so the note on the page now says "Weeks 12 and 13". The entry's own notes
     and results file are kept as written.
  2. A game-script build kept the limits but did not say so under the lineups. `scriptBuild` now returns the same
     `limits` text as the other builds.
- **Checked at the merge.**
  - `research/experiments/limits_paths_check.js`: every build the page can start, on the two real slates of Dec 7,
    with limits that bite; every player and captain counted. 22 builds, no limit exceeded. On DAL at SEA the builder
    alone puts Sam Darnold in 8 of 10 lineups and one captain in 4; with 40% and captain at most 2 the most-used
    player is in 4 and the most-used captain in 2.
  - `research/experiments/limits_off_same_check.js`: with no limit set, the patched builder against the one live as
    Version 233, 19 builds on the same slates: the same lineups in the same order with the same notes, every time.
  - `research/experiments/browser_limits_check.js` (35): where the box is, the options, the heading in words, each
    build's lineups read off the page and counted, fewer lineups with the reason, kept between pages, gone after a
    reload, Classic without a captain limit, one lineup per contest, tonight's plan, 390 and 1280 px.
- **Open points for the building session (not changed).**
  - After a limit is changed the last lineups stay on the page until the next build (their own "Your player limits"
    line still names the limits they were built with). Line moves and most switches clear them.
  - The box is hidden with one lineup, but limits set earlier in the visit still reach "Your contests tonight".
  - `zeroLimits` is unused.
- **Not tested.** Limits against real contest results beyond the replay above; the page inside claude.ai.

## Late swap for all your lineups (Dec 7 2026, queue entry 4 from the building session; live as Version 235)
The building session's notes are kept as written in `research/late_swap/NOTES.md`. In short:
- **What it does.** A "Late swap for all your lineups" box on DFS > My lineups (`ui/src/lateswap.jsx`), on Classic
  slates only (a Showdown locks at kickoff). The lineups are the ones in the DraftKings entries file (My Contests,
  Edit Entries, Download) or the ones saved in the app for the slate in view. Two ways to swap: "Only fix players who
  are out" (the default) replaces players who are out or have no projection and leaves every other spot; "Best
  projection for every open spot" re-picks every spot whose game has not started.
- **The rules every swap keeps.** A player whose game has started stays. A player coming in has not started, fits the
  spot, the salary left and the team limit. No two lineups end up the same. A player swapped into one lineup counts
  for a little less in each later lineup (up to 30% less if every lineup took him), so the set does not pile onto one
  late player.
- **What comes out.** For each changed lineup: who goes out and why, who comes in, the change in projection and
  ceiling. Then "Download the changed entries file" (every entry ID and every unchanged lineup kept; the owner uploads
  it on DraftKings himself), "Download the N new lineups", and for saved lineups "Apply to the saved lineups" (the
  same write the single-lineup button makes: the lineup and a "changed here" time, in the person's own lineups).
  Nothing is sent to DraftKings, and checking swaps writes nothing.
- **In the builder** (`artifact/dfs.js`): `lateSwapSet`, `netSwap`, `scoresSoFar`, `chaseMix`, `climbOpen`;
  `lateSwap` takes `exclude`, `valOf`, `whyOf`; `gradeLineup` rows carry the player id. A third way, "chase" (aim open
  spots by how the started players did), is in the builder and tested but not offered on the page: it did no better.
- **`lateSwap` itself changed, so the two buttons on every saved lineup changed too.** After the first answer it now
  tries one player at a time until no single change helps, and "Re-optimize open spots" also starts from the lineup as
  it is and keeps the better of the two. See "Checked beyond the entry's tests" below for what that did.
- **What was measured (building session; `research/late_swap/late_swap_replay.js`).** Three finished DraftKings
  Classic slates (Week 12 Main and Sunday to Monday, Week 13 Main), 20 lineups built three times each from the app's
  pregame projections, swapped one minute before the first Sunday afternoon kickoff, scored with real points. The
  "news" is a stand-in: late-game players projected 8 or more who turned out to have no stat line were marked out.
  Change against no swap, average lineup / best lineup: fix players who are out +1.33 / +0.54; re-pick for the whole
  set +1.83 / -0.06; re-pick one lineup at a time +1.73 / -2.86; chase +1.69 / -2.35; aim at ceiling +1.86 / -0.06.
  In 300 model-drawn versions of each slate: best lineup 171.55 with no swap, 172.38 with the fix, 172.27 with the
  re-pick. The best lineup was higher with the fix in 1 of the 9 runs. Three slates is a small test, and the page's
  own note says so. Two more Classic slates wait for DAL @ SEA to be final.
- **Re-run at the merge.** The replay on `research/multi_contest/dfs_archive.json`, same seeds (11, 23, 37), with the
  merged builder: all twelve summary rows (six ways, real points and model draws) exactly as in the entry's
  results file.
- **Changed at the merge.** A player the app leaves out by its own rules (on this week's injury report, or back from
  missed games and not on the report) has no site status, and the reason read "Emanuel Wilson is listed" with nothing
  after it. The reason now uses the words the saved-lineup alerts already use (`outWhy` in `artifact/dfs.js`): "has
  not played since Week 7 and is not on this week's injury report". Wording only.
- **Checked beyond the entry's tests.**
  - `research/experiments/late_swap_engine_check.js`: on the three replay slates, 20 lineups each, the changed
    `lateSwap` against the one live as Version 234, one lineup at a time. By the number each lineup aims at (its own
    mix of projection and ceiling) the changed one was never lower: the same in 54 of 60 and higher in 6 for the fix,
    the same in 28 of 60 and higher in 32 for the re-pick. The live app's "Re-optimize open spots" suggested a swap
    that lowered a healthy lineup's own number in 20 of the 60; the changed one in none. For the whole set, both
    ways: every lineup legal by the builder's own rules check, every started player kept, nobody in after his
    kickoff, no two lineups the same, no out player left in an open spot.
  - `research/experiments/browser_lateswap_check.js` (57): the box on the live Mon-Thu Classic slate of Dec 7 with
    the entry's made-up entries file and projections, the page's clock set to 3 PM ET Monday and 8:30 PM ET Monday.
    Every lineup in every downloaded file is checked against the real salary file by the script, not by the builder:
    spots, salary, started players kept, nobody in after kickoff, no two the same, entry IDs and the empty entry
    kept. Saved lineups: built before kickoff, swapped after, applied; one write, to the person's own lineups, with
    nothing else in them changed. The two single-lineup buttons still answer. 390 and 1280 px, no page errors.
- **Open points for the building session (not changed).**
  - An out player whose game has started cannot be swapped, and the box says nothing about him.
  - The box takes the late swap setting from the contest picked on the Build page, the single-lineup buttons from
    each saved lineup's own contest.
  - "Checked at" shows the device's clock time of the check, and the result stays on the page: a result read an hour
    later may list a player whose game has since started. Checking again is one tap.
  - `scoresSoFar` is computed on every check and only the unoffered chase way uses it.
- **Not tested.** A real DraftKings entries file with a real late swap (the entries file here is made up on the real
  salary file); an upload of the changed file to DraftKings; the page inside claude.ai.

## Results tracker (Dec 7 2026, queue entry 5 from the building session; live as Version 235)
The building session's notes are kept as written in `research/results_tracker/NOTES.md`. In short:
- **What it does.** A "Results tracker" section at the top of DFS > Results (`ui/src/tracker.jsx`, engine
  `artifact/tracker.js`). Every lineup saved in the app is graded with real points from `dfs_results.json` (the
  existing `DFS.gradeLineup`), and money is added from the DraftKings contest history file (My Contests, History,
  Download) or typed in for one contest at a time. It shows a money line (entries, contests, in, back, net, return,
  share of entries that won something), a lineups line (saved, final, average points, gap to projection, share that
  beat projection), week by week, setting by setting, by how the lineup was built, by slate type, and each contest.
  "Export every lineup (CSV)" gives one row for each saved lineup. A short box on Pick Hub > Results gives the app's
  value-tag record and the DFS lineups in one line each, with buttons to DFS > Results and the Lines tab.
- **How money is matched.** A history row belongs to an app contest when its contest number equals the contest ID
  saved with that contest (the contest finder and "Your contests tonight" fill it). Inside a contest, an entry is
  matched to the saved lineup whose real points are within 0.51 of the entry's, one to one. Entries that match no
  saved lineup still count in the contest's money. Contests the app has no record of count in the money total and are
  named apart. A typed amount counts the contest's fee once for each lineup marked entered (or each saved lineup when
  none is marked) and is spread evenly over them.
- **The settings record.** Each lineup saved from now on carries `cfg`: how it was built (mode, style, how many) and
  on, off or "did not apply to this slate" for weather, prop lines, questionable players, the missed-games rule, a
  moved game line, player limits, top-3 totals, the popular-player limit, rival lineups and the one-running-back rule.
  It is written by both save paths on the Build page and by "Save all in the app" on tonight's plan. Lineups saved
  earlier have none and count in the totals only. A comparison is shown only when there are saved lineups on both
  sides, and says "Too few lineups to read much into yet" under 20 final lineups on either side.
- **What is saved, and where.** In the person's own lineups document (`data/users/<id>/dfs`), nowhere else: `cfg` on
  each newly saved lineup, and `track` = `{ history, historyAt, won }` (the NFL rows of the history file, when it was
  read, typed winnings by contest). No database rule changed. Lineups already saved are not rewritten. Nothing is
  sent to DraftKings.
- **Changed at the merge.** The history rows live in the same document as the saved lineups, and one document holds at
  most 256 KB (about 250 bytes a row). A history file that would take the document past 200 KB is now refused whole,
  in plain words, before anything is saved, so a big file cannot block saving lineups. About 790 entries fit beside
  no saved lineups, fewer beside many.
- **Left out.** The entry's two headless browser checks and their seed files (written for the building session's
  sandbox). Replaced by `research/experiments/browser_tracker_check.js`.
- **Checked at the merge** (`research/experiments/browser_tracker_check.js`, 48). Five saved lineups made from real
  Week 12 players and points in the app's results file, one for tonight's DAL @ SEA, and a made-up history file.
  Every number the page shows is worked out by the script from the results file and the history rows, not by the
  tracker: average points, gap to projection, weeks, both sides of each setting with their money, builds, contests,
  typed winnings, the export, removing the history. Reading a file again does not double entries. A file that is
  not a history file and a file that is too big are refused with nothing written. Every write went to the one
  document, and the saved lineups in it were byte for byte unchanged by the history. The settings record is checked
  on the Build page (with and without a player limit) and on tonight's plan. 390 and 1280 px, signed out, no page
  errors.
- **Not verified: the DraftKings history file itself.** The column names (`Sport`, `Game_Type`, `Entry_Key`, `Entry`,
  `Contest_Key`, `Contest_Date_EST`, `Place`, `Points`, `Winnings_Non_Ticket`, `Winnings_Ticket`, `Contest_Entries`,
  `Entry_Fee`, `Prize_Pool`, `Places_Paid`) are from memory of DraftKings' download. No real file was read by either
  session. A file without a contest number, entry fee and winnings column is refused in plain words. A real file
  should be read once and its money line checked against DraftKings before the numbers are relied on.
- **Open points for the building session (not changed).**
  - Keep the history in a document of its own, or keep this season only: the refusal above is a guard, not a fix.
  - The settings record reads the switches when "Save" is tapped, not when the lineups were built. A player limit
    changed after a build leaves the old lineups on the page, and saving them then records the new state. Tonight's
    plan records the Build page's popular-player and rival-lineup switches, which that plan does not use (only with
    an ownership file loaded).
  - "N% of entries won something" counts history entries only, while the entries count beside it includes typed
    contests.
  - On a phone the week and build tables scroll sideways inside their own box: the points columns are off screen
    until swiped.
  - An average is rounded twice and can be 0.1 off in the last digit.
  - Only the first 8 contests without money get a box to type what they paid.
  - Pick Hub > Results now loads the three DFS data files (about 280 KB together) the first time it is opened.
- **Not tested.** A real DraftKings history file; real money results; the page inside claude.ai.


## Build all by each contest's chip, the lead-back lineup, the low-scoring lineup (Dec 8 and Dec 11 2026, two queue entries from the building session; merged and published Dec 13)
The building session's notes are kept as written in `research/multi_contest/NOTES_build_all_risk.md` and
`research/multi_contest/NOTES_low_score.md`. In short:
- **By chip.** In "Your contests tonight", Build all used to pick every single-entry contest's lineup for prize money
  back. It now goes by the contest's Safer / Balanced / Bold chip (`DFS.buildForContests`, `base.byRisk`, on unless
  `false`): Safer = 0.6 of the cash rate plus 0.4 of prize money back, Bold = 0.6 of the top-1% rate plus 0.4 of
  prize money back, Balanced = prize money back, each scaled by the best candidate for that contest (`RISK_MIX`).
  Each lineup's line on the plan card now also says how often it cashed in the test runs.
- **Missing payout.** A contest whose payout has not been read or typed gets its chip from the field size alone. One
  alert above the Build all button names those contests (`dfs-night-nopay`).
- **The favorite's lead back** (`leadBackLineup`, `base.leadBack`; Showdown, two or more single-entry contests; a
  checkbox, ticked to start with). One lineup has the favorite's lead running back at captain with that team's kicker
  and defense, built on the "favorite controls the game" script and put back on the plain projections. The favorite
  comes from the game line when there is one, else from the projections.
- **A close, low-scoring game** (`lowScoreLineup`, `DFS.LOW`, `base.lowScore`; Showdown, three or more single-entry
  contests; a checkbox, ticked to start with). One lineup has a kicker or a defense at captain and both defenses,
  built on the "low" script. Quarterbacks stay in play (`LOW.qb: false`).
- **Different captains still hold.** Both lineups must fit with a different captain in every contest. One that cannot
  fit by the second loosening is left out with a warning, the low-scoring one first. With three contests and both
  boxes ticked, two of the three lineups are these two and one is picked freely.
- **Missed-games rule.** Unchanged. Tonight's checklist now also names every player the rule left out who usually
  scores 8 or more points ("left out: hasn't played since Week N and isn't on the injury report; if he's not on the
  inactive list, add him back"), so the 90-minute inactive check catches the ones who do play.
- **What the replays showed** (the building session's, `research/multi_contest/risk_replay.js` and
  `low_replay.js`). Past Showdowns, the six contests the owner entered on Dec 7 ($44 a slate), real points against an
  assumed 1,000-lineup field built from projections. The field is an assumption, and four of the six payout tables
  are estimates.

  | Build all | slates | $ back, any one slate capped at $200 | cashes |
  |---|---|---|---|
  | As it was (prize money back) | 24 | $925 | 30 of 144 |
  | By chip | 24 | $722 | 31 of 144 |
  | By chip + lead back | 24 | $761 | 33 of 144 |
  | By chip + lead back | 26 | $810 | 35 of 156 |
  | + low-scoring lineup (as built) | 26 | $1,229 | 41 of 156 |

  Uncapped totals are driven by single first-place-sized wins. **No edge is proven.** Going by the chips cashed about
  as often as before and returned a little less; the change makes the plan match the chips shown, it does not show
  more money in testing. The low-scoring lineup itself cashed on 4 of 26 slates.
- **The replays, run again at the merge with the merged code** (`research/multi_contest/README.md`). The saved rows
  add up to the tables above. `risk_replay.js`, all four ways on its 24 slates: every row identical to the saved
  rows. `low_replay.js` on its 26 slates: the baseline and the as-built variant identical on every slate. Its other
  two variants (quarterbacks left out, one defense only) no longer give the saved rows, because the default they
  lean on (`LOW.qb`) was flipped to "kept" after those rows were saved.
- **Against Build all as it is live, and on nine slates the entries never saw** (run at the merge: the same contests
  and assumptions; the nine are the Week 14 Showdowns that had finished by the evening of Dec 13). Money back with
  any one slate capped at $200, then cashes:

  | Build all | the 26 slates | the 9 new slates | all 35 |
  |---|---|---|---|
  | As it is live (prize money back) | $861, 32 of 156 | $504, 17 of 54 | $1,365, 49 of 210 |
  | By chip + lead back | $810, 35 of 156 | $411, 12 of 54 | $1,221, 47 of 210 |
  | + low-scoring lineup (as built) | $1,229, 41 of 156 | $408, 15 of 54 | $1,637, 56 of 210 |

  As built, the new default did better than today's on the slates it was built on and worse on the nine that came
  after. Slate by slate over the 35: more money back on 20, less on 14, the same on 1; one slate (WAS @ TEN, Week
  13) is $187 of the $272 difference. By chip alone on the nine new slates: $488, 17 of 54. It still proves no edge.
- **Changed at the merge.** `buildForContests` goes by the chips unless told otherwise, and the Build step's "One
  lineup for each of my contests" calls it too. The entry's notes describe the change for Build all only, and on the
  Build step it had two side effects: the picks went by chips that step does not show, and every build ended with
  one "No payout read" warning per contest, pointing at a payout button that step does not have. That call now
  passes `byRisk: false` (`ui/src/dfs.jsx`), so the Build step builds as the live app does: the same six lineups on
  the Dec 7 Showdown, old build against new.
- **Left out.** The entries' two headless browser scripts (written for the building session's folders). Replaced by
  `research/experiments/browser_build_all_risk_check.js` and `browser_lowscore_check.js`.
- **Checked at the merge.** `tests/dfs.test.js` 70 of 70 (3 new). `browser_build_all_risk_check.js` (31) and
  `browser_lowscore_check.js` (21) on the DAL @ SEA Showdown and a Classic slate of Dec 7 and on the Week 12 test
  data: the alert names the unread contests and drops one when its payout is typed; both boxes are shown, ticked and
  hidden when they should be; the lead-back captain is a running back on the favorite by the slate file and the
  game's implied points, with that team's kicker and defense; the low-scoring lineup has a kicker or defense at
  captain and both defenses; captains differ; each box unticked removes its lineup; the checklist names Emanuel
  Wilson (Dec 7) and Bijan Robinson (Week 12 data) from the projection file. 390 px, no sideways scroll, no page
  errors.
- **Open points for the building session (not changed).**
  - Warnings say "favourite's" where the page says "favorite's".
  - The alert points at "(Payout)", but the buttons are named "Read payout screenshot" and "Type payout".
  - Should the Build step's "One lineup for each of my contests" go by the chips too? Then it needs the chips and a
    payout box on that step (see "Changed at the merge").
  - Build all goes by the chips on Classic slates too; the replays are Showdown only.
  - With three contests and both boxes ticked, only one of the three lineups is picked freely.
  - Bolder or Safer pressed on the lead-back or the low-scoring card swaps that lineup out and its tag goes; the
    message does not say so. And with both in the plan, the lineup Bolder swaps in for the free card can already be
    the highest-floor one left, so Safer then says none is left (Dec 7 data; the standing merge check was rewritten
    for it, `research/experiments/README.md`).
  - `low_replay.js` no longer reproduces its saved `low` and `low1dst` rows (the default flip above).
  - The setting name reads backwards: `LOW.qb: false` means quarterbacks are kept.

## Up to 150 lineups and the simple builder (Dec 21 2026, queue entry dfs-150-easy; merged Dec 25 2026)

The owner asked for "the max amount of lineups" (150, the most DraftKings takes from one person in a contest) and for
a builder "as if a 10 year old could use it". One entry from the building session covers both.

- **150 lineups** (`artifact/dfs.js`). `MAX_LINEUPS` is 150. `maxLineups(contest)` is the contest's own entry limit
  when it has one, else 150; picking a contest with a lower limit lowers the count. `LINEUP_COUNTS` are the steps
  the menus offer past 20 (25, 30, 40, 50, 75, 100, 125, 150).
- **Speed.** While lineups are picked for a set, each candidate's count of players shared with the lineups already
  picked, and of top-slice slates not yet covered, is kept up to date instead of being recounted. On Classic sets
  over 20 lineups fewer extra candidates are built for each spot (720 / lineups, at least 8; 36 before and still 36
  for Showdown and for 20 or fewer). With "Builder decides", sets over 20 (`AUTO_TRIAL`) compare the ways of
  building at 20 lineups and build only the winner in full: the ways are not compared at full size, and the page
  says so.
- **Notes.** Past three "Lineup N ..." notes, the first two stay and the rest are counted in one line.
- **The simple builder** (`EasyBuilder` in `ui/src/dfs.jsx`), first on the Build page: 1 pick your games (four
  slates, the picked one first, then the next to start; a button lists all), 2 pick your contest (up to four: the
  biggest-prize multi-entry up to $25, the biggest single-entry, a small multi-entry, a double-up; plus "I'm not
  sure"), 3 how many lineups (1, 3, 5, 10, 20, 50, 150 or the contest's most, with the cost), 4 Must have / Leave
  out for the 8 highest-projected players (30 with "Show more"), then one Build button with a progress bar. It
  builds the "Builder decides" way. "More options" (remembered on the device) shows the whole builder as before.
- **Results at 150.** 12 lineup cards, then "Show 20 more" / "Show all"; Download and Save also at the top; the
  per-lineup lines stop at 20 with a count; a mix of styles over 20 lineups is set as counts of Safe and Upside.
- **Saving** (`ui/src/store.js`). One database document holds 256 KB. A saved lineup took about 3.1 KB on the Week 16
  main slate, so 150 took 471 KB. The lineups are split by size over up to 12 documents; the first holds everything
  else (contests, results history, what was learned) and says how many parts there are. Saves from before load
  unchanged, and a save that fits one document is still one write.

**Changed at the merge** (commit "At the merge of dfs-150-easy"):

1. *A save that failed partway lost lineups.* As delivered, every save wrote over the same part documents, then the
   first document. Reproduced: 150 saved, 5 removed, the last write failed; after a reload the 5 removed were back
   and 5 others were gone. Now two sets of part documents take turns (`dfs_p2`, `dfs_p3`, ... and `dfs_p2b`,
   `dfs_p3b`, ...). A save writes the set the stored first document does not point to, then the first document,
   which names the set. Until that last write lands, a reload reads the previous save, whole. Saves also run one
   after another, so two quick changes cannot mix their parts. After a save lands, the parts it replaced are
   emptied; nothing reads them.
2. *The results tracker would have refused every DraftKings history file once 150 lineups were saved.* It measured
   the whole document, lineups included, against 200 KB. It now measures what must sit beside the lineups
   (`dfsDocFits`: everything but the lineups up to 150 KB, or all of it within 200 KB as before).
3. *The Lineups menu under More options had lost 11, 13, 14 and 16 to 19* for contests that allow more than 20. The
   live page offered every number from 1 to 20; it does again, then the steps.
4. *Wording.* For sets over 20 the "Builder's pick" note counted a 20-lineup plan and did not say the ways of
   building were compared at 20; it now counts the set that was built and says so. The line "about a minute on a
   phone for 150" was not measured on a phone; it now reads "150 can take a couple of minutes on a phone", from the
   slowed-processor run below.
5. The research scripts in `research/dfs_150/` read the engine and the data folder from the environment, not from
   the building session's folders; `same_picks.js` is new.

**Checked at the merge** (Week 16 live data of Dec 25 2026, 11:08 AM ET: 24 DraftKings slates, 2,438 contests):

- `tests/dfs.test.js` 71 of 71 (one new, for 150). `tests/dfs_save.test.js` 8 of 8 (new at the merge: the page's own
  store code against a stand-in database that refuses documents over 256,000 bytes and can fail a write; 4 of the 8
  fail on the entry as delivered). All node tests 164 of 164; `tests/test_dfs.py` 48 of 48; the `unittest` suites
  23; `tests/test_grade.py` passes; `tests.test_race` 22 of 22.
- `research/dfs_150/same_picks.js`: sets of 5 and 20 lineups built with the engine from before the entry and the
  engine now, same slate, settings and seed: the same lineups, set numbers and notes in 16 of 16 builds (Main
  Classic and LAR @ SEA Showdown, two ways of building, seeds 1 and 2).
- `research/dfs_150/run.js` and `lim.js` in node: 150 Classic on the Main slate in 3.9 s by styles and 15.8 s with
  "Builder decides"; 150 Showdown (LAR @ SEA) in 1.9 s and 4.2 s; all 150 different each time. With a lock, an
  exclude, a 40% limit for everyone and 20% for one player: the lock in 150 of 150, the excluded player in none,
  the 20% player in 30, nobody else above 60.
- The smaller candidate count on Classic sets over 20, measured on the Main slate at 150 by styles, seeds 1 to 3,
  36 extra candidates per spot against the entry's 8: 12.3 to 13.8 s against 3.9 to 4.3 s; at least one lineup in
  the top 1% on 77.0%, 78.5%, 76.2% of simulated slates against 76.5%, 78.3%, 77.6%; average projection 0.5 to 0.8
  points lower; average chance to beat the assumed cash line 0.7 to 1.2 points lower (about 31% to about 30%). One
  slate and simulated slates only: it says the faster build gives up little there, not that it gives up nothing.
- `research/experiments/browser_dfs150_check.js`, 48 of 48, the built page at phone width in Chromium with a
  stand-in runtime: the four steps and what each offers (worked out in the check from the data), the cost line
  (150 x $25 = $3,750 for the first contest offered that day), a single-entry contest lowering the count to 1, Must
  have and Leave out, a 150-lineup build (17 to 19 s at full speed here), the 12 cards and the buttons for more, the
  download (one file, 150 different lineups, the Must have player in each, the left-out player in none), saving
  (3 documents, each under the limit) and reading back after a reload (150 on My lineups), a failed save leaving
  all 150, More options (the whole builder, the menus, remembered after a reload), a 17-lineup Showdown double-up,
  a wide screen, and the 150 build with the processor slowed four times (121, 130 and 152 s in three runs).
- `research/experiments/old_new_pages_compare.js`: the live build against this one on the same data with the clock
  stopped: 44 of 46 page views read the same; the two that differ are the Build page at 390 and 1280 wide.

**Not tested.** A real phone, and the page inside claude.ai. The real database: how long three writes of about
470 KB take, and whether it limits them (every change to a saved lineup, such as marking one entered, sends all
the parts again). Two devices saving at the same moment. FanDuel slates at 150. Late swap for all, and "Your
contests tonight", with 150 saved lineups. Whether DraftKings takes one upload file of 150 rows. Whether 150
lineups from this builder do better or worse in real contests than fewer: nothing here measures that.

**Known and left as it is.** A page that cannot read the saved lineups shows none, and saving from that page would
replace what is stored; that was so before, and reading parts adds reads that can fail. If the page were ever put
back to a version from before this entry, a set saved in parts would show only its first part until the newer page
is back; nothing is deleted by that.

