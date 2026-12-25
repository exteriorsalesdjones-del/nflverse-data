# Experiment scripts and their output (research log, runs 5, 9, 10 and 11)

These ran against a trial copy of `artifact/dfs.js` with one addition: an optional cap on the correlation of two
lineups' simulated scores (`settings.maxCorr`). The trial copy and the data files they read lived in the session
scratchpad (`S` in the scripts), so the scripts are kept here as a record of exactly what was run, with their output.
Nothing in the app uses them.

Run 9 (Dec 2): `small_sets.js` (sets of 2 to 5 lineups under the three settings; logs `small_sets_week13_main.log`,
`small_sets_week13_thumon.log`, and `small_sets_week12_real.log` with real points), `which_limit.js` (which default
limit binds at five lineups; `which_limit.log`) and `single_entry.js` (one lineup: tournament pick against highest
projection; `single_entry_week13.log`, `single_entry_week12.log`). They used a trial copy made the same way from the
Dec 2 `artifact/dfs.js` (`dfs_corr2.js`).

Run 10 (Dec 2): `week12_quarterbacks.py` (recent quarterback misses by name, and DraftKings' dearest quarterback
against the main passer in Week 12) and `week12_no_shows.py` (every Week 12 player projected for 5+ points who recorded
nothing, with what each free source said beforehand). Both read files from the session scratchpad (`S`); the history
test itself is `research/starters_noshows.py`.

Run 11 (Dec 2): the history test is `research/stacks_real.py`. Here:
- `stack_cost.js`: what each stack rule costs in projection with real salaries, using `artifact/dfs.js` unchanged
  (`stack_cost_week12_main.log`, `stack_cost_week12_early.log`, `stack_cost_week13_main.log`,
  `stack_cost_week13_thumon.log`).
- `tie_weakening.js`: whether the simulation weakens its ties on a real pool (`tie_weakening.log`).
- `stack_table_trial.js`: sets built with today's kind of tie table against the finer one
  (`stack_table_trial_week*.log`). The tables are in `stack_table_trial_ties.json`, made by
  `stack_table_trial_ties.py` from the six seasons of left-out projections that `stacks_real.py` keeps with
  `STACK_CACHE`.
- `stack_rules_corrected.js`: the stack rules inside a simulation with both corrections
  (`stack_rules_corrected_week*.log`; curve tables in `stack_rules_corrected_curves.json`).
The last two used trial copies of `artifact/dfs.js` in the session scratchpad. `dfs_rank.js`: in `simulate()` a
player's role comes from his rank on the team (WR1, WR2, WR, TE1, TE) when `model.rank_roles` is set, and the final
report can be drawn from `settings.judgeModel`. `dfs_both.js`: the same, plus in `outcomeCurve()` beyond the last
range the quantiles above the median become `median * r + (q - median) * r ** tab.k`, with `r` the projection over
the last range's mean (`tab.k` 0.5 in the trial, 1 = today's rule).

Run 12 (Dec 3, build day):
- `script_sets_app.js` + `.log`: the game-script set as the app now builds it (`D.scriptBuild`) and the two
  single-game rules, on the archived real single-game slates, scored with real DraftKings points. Uses the app's
  engine unchanged. Input: the app's `data/dfs_archive.json`.

Run 13 (Dec 3, build day, part 2):
- `learning_check_app.js` + `.log`, `learning_week12_app.json`: the weekly check exactly as the app runs it
  (`D.weeklyCheck`) on the archive, with its timing; the Week 12 record it produced.
- `injury_rules_week12.js` + `.log`: what the injury rules as built would have done with the Week 12 statuses, against
  what those players scored.
- `browser_learn_check.js`, `browser_injury_check.js`: the phone-width browser checks for the two new parts. They
  answer the page's requests from a folder on disk (env `ROOT`, with the built page at `dfs1/index.html` and data in
  `dfs1/data`; `dfs2`/`dfs3` are copies whose `dfs.json` has `inj_week` set to this week / last week) and replace the
  database with an in-memory stand-in.

Run 14 (Dec 3, build day, part 3):
- `corr_rule_port_check.js` + `.log`: the score rule as built into `artifact/dfs.js` against the fixed limits, on the
  two Week 13 multi-game slates (12 seeds, 4,000 report slates). Level on Main, ahead on Thu-Mon: the reason the rule
  is a choice and not the default. Inputs: a copy of the live `data/dfs.json` and `data/dfs_dk.json` (env `PROJ`,
  `DK`, or the scratch paths under `S`).
- `missed_games_week13.log`: who the missed-games flag marks on the real Week 13 files, and that nothing else in the
  projections changed.
- `browser_run14_check.js`: the phone-width browser check for the stack numbers, the score-rule switch and the
  "back from missed games" line (same folder layout as the run 13 checks; `dfs2/data/dfs.json` carries `miss` on two
  playable players and one who is out, named in `run14/back_names.json` under `S`).

Run 15 (Dec 4, re-test and freeze):
- `browser_run15_merge_check.js`: after merging another session's published page changes ("build around players",
  "check my own lineups") with run 14's, do both still work, and is the score rule withheld when a player is locked.
- `browser_run15_week13_check.js`: the merged page on a copy of the live Week 13 files of Dec 4 (folder `dfs13`
  under the same test root): slates load, the injury line names the week, default builds work on the Main slate and
  on a single game.

Run 16 (Dec 4, Friday's data):
- `friday_slates_check.js` + `.log`: the frozen engine on each of the 19 DraftKings slates of the weekend with
  Friday's live files: who is left out and by which source, and one default set of five per slate, checked for
  legality. Inputs: copies of the live `data/dfs.json` and `data/dfs_dk.json` (env `PROJ`, `DK`).

Run 17 (Dec 4, evening, second merge):
- `browser_run17_styles_check.js`: after merging the other session's "build styles" and "why each player" with
  runs 14 to 16: a style build on a single game and on the Main slate of the Week 12 test data, and the run 14 to 16
  additions beside it.

Run 18 (Dec 5, morning, real game statuses):
- `week13_statuses_patch.py`: gives a copy of the live slate file each candidate's game status from the public
  injury report, by the rule the full refresh uses; nothing else changes. The projection step is then run on it.
- `week13_statuses_slates.log`: `friday_slates_check.js` on the resulting projections (19 slates).
- `browser_run18_statuses_check.js`: the frozen page on those projections (folder `dfs13s` under the test root).

Run 19 (Dec 5, afternoon): `browser_run18_statuses_check.js` now takes `DIR` (another data folder under the test
root) and `LIVEPAGE=1` (skip the two checks on sentences that only the unpublished build has), so the page that is
live can be checked on the live data after Saturday's refresh.

Run 20 (Dec 5, evening): the last scheduled run. No new experiment; the final summary is the last entry of
`docs/DFS_RESEARCH_LOG.md`.

Merge of Dec 7 (the four-page layout with the other session's "Your contests tonight", one lineup per contest, the
stack rule in the automatic build and the narrowed missed-games rule):
- `browser_merge_dec7_check.js`: each merged piece in its place in the layout and still doing its job. Needs a test
  root (`ROOT`) with the built page over the live data of Dec 7 (`DIR`, a Showdown and a Classic slate with
  DraftKings tournaments) and over the Week 12 test data (`DIR2`, one player who missed two games and one who
  missed one). It does not judge a lineup's quality. Its Bolder / Safer step was rewritten on Dec 13 (39 checks):
  with the lead-back and low-scoring lineups in the plan, the lineup Bolder swaps in for the first card on the Dec 7
  data is also the highest-floor one left, so Safer truthfully finds none there. A press must now either swap and
  say so, or change nothing and say none is left, and Safer must swap on one of the cards.
- `browser_ux_dec7_check.js`: the Build page order now allows "Your contests tonight" after the slate.
- `browser_run14_check.js`: its missed-games check now expects the narrowed rule (missed two or more games and not
  on the injury report: left out; missed one: flag only, no number applied).

Queue entry 2, game line moves (Dec 7):
- `browser_line_moves_check.js`: the feature in the four-page layout. Part 1 on the live data of Dec 7 as it is
  (its odds feed is older than its projections, so nothing may be applied by itself); part 2 serves the same data
  with the DraftKings line of the Showdown's game changed and stamped after the projections, so the feed path runs
  on the real file shapes. Needs `ROOT` and `DIR` like the merge check.
- `line_moves_props_overlap.js`: how far the line adjustment and the prop-line blend overlap for one slate and one
  typed line (`DATA`, `SLATE`, `TOTAL`, `SPREAD`). Arithmetic only; it does not say which number is closer to
  real results.

Queue entry 3, player limits (Dec 7):
- `browser_limits_check.js`: the box in the four-page layout, on the live data of Dec 7: where
  the box is, what it offers, and every built lineup read off the page and counted against the limits. Needs `ROOT`
  and `DIR` like the merge check.
- `limits_paths_check.js`: every build the page can start, with limits that bite, on the real slates in `DATA`;
  counts every player and captain. It checks that the limits hold, not whether they help.
- `limits_off_same_check.js`: with no limit set, the builder before the entry against the builder after it, every
  build path, lineup for lineup (arguments: the earlier source folder, this folder, the data folder).

Queue entry 4, late swap for all lineups (Dec 7):
- `browser_lateswap_check.js`: the box on DFS > My lineups, on the live Mon-Thu Classic slate of Dec 7, with the
  page's clock set before and after the Monday kickoff. Every swapped lineup is checked against the salary file by
  the script itself. Needs `ROOT` and `DIR` like the merge check; it brings its own stand-in for the claude.ai
  runtime (one signed-in person, an empty database that records every write, downloads kept in the page).
- `late_swap_engine_check.js`: the changed `lateSwap` against the one in the live app, one lineup at a time, and
  the set rules, on the three finished Classic slates of the entry's replay (arguments: a folder holding the live
  app's `artifact/dfs.js`, this folder, the archive). It compares the number each lineup aims at, not real points.

Queue entry 5, results tracker (Dec 7):
- `browser_tracker_check.js`: the tracker on DFS > Results and the box on Pick Hub > Results. It makes saved lineups
  from real Week 12 players and points in the results file under `DIR`, and a made-up DraftKings history file, and
  works out every number the page should show itself. Also the settings record on newly saved lineups, the refusal
  of a file that is too big, and where each write goes. No real DraftKings history file is involved. Needs `ROOT`
  and `DIR` like the merge check.


Game tags, division game and must win (Dec 13; built by the publishing session at the owner's request, not a queue
entry):
- `browser_game_tags_check.js`: the two tags on Home, Pick Hub, Lines and Props and the "Game tags" section of "How
  this works", on the live data of Dec 13 with the tags added by `refresh/race.py`. It works out every expected tag
  itself (the division list from the schedule fixture, the must-win rows from the data), compares every number in
  the history paragraph with `research/game_tags/tags_history.json`, and also opens the page on made-up must-win
  rows, on data without the new fields, on a wide screen and signed out. Needs `ROOT` (a folder holding `tags/` and
  `old/`, each a page with its `data/`) and `OUT` (for screenshots). It checks that the tags are shown as worked
  out, not that they help any pick.
- The check of both ideas against 2002–2025 is `research/game_tags/tags_history.py` (notes beside it).

Queue entries of Dec 13 (merged that day):
- `browser_build_all_risk_check.js` (entry build-all-risk): Build all by each contest's chip in "Your contests
  tonight": the missing-payout alert (and a payout typed in to clear it), the lead-back checkbox and its lineup, the
  cash rate on each card, the regulars the missed-games rule left out on tonight's checklist, a Classic slate, and
  the Build step's own one-lineup-per-contest mode, which is left as it was. Positions, teams, the favorite and the
  missed-games numbers come from the data files, not the page. Needs `ROOT`, `DIR` (the live data of Dec 7) and
  `DIR2` (the Week 12 test data) like the merge check.
- `browser_lowscore_check.js` (entry low-score): the low-scoring checkbox and its lineup (a kicker or defense at
  captain, both defenses, by the slate file), beside the lead-back lineup, with each box unticked in turn, with two
  contests, and on a Classic slate. Needs `ROOT` and `DIR`.
- `browser_notes_check.js` (entries twoplus-note, model-only-tag, props-age-note, marker-caption): the four notes
  from the research routine, on the live data of Dec 13 with the page's clock set to five different times (half an
  hour after a price pull, just over two hours after it, Thursday night with a game under way, Sunday morning, after
  the last kickoff). Which rows should carry "Model only", how old the prop prices are and what the marker's record
  is are worked out by the script from the slate, the feed, the props file and the grades file. Needs `ROOT` (a
  folder holding `tags/`, as for the game-tags check) and `OUT`. It does not test the research behind the notes.

- `browser_game_sim_check.js` (entry game-sim): the bet slip with same-game legs, in fourteen shapes (seven the
  headline uses, three tested and not used, three not tested, one with no same-game legs), plus a wide window, taking
  a leg off in the page, and how long the page is busy at full speed and with the processor slowed four times. The
  multiplied chance is worked out from the legs; the simulated one by running `artifact/game_sim.js` in node on the
  same slate file (fixed seed, so the page must show the same tenth of a percent). Needs `HTML` (the built page),
  `DATA` (a folder with the live `data/*.json`) and `OUT`. It does not test whether the simulation is right.
- `old_new_pages_compare.js` (written for entry game-sim): the old build against the new one on the same data with
  the clock stopped, every page at 390 and 1280 wide with an empty slip, and four pages with single legs from two
  games on the slip. The words must be the same. Needs `OLD`, `NEW` and `DATA`.
- `browser_dfs150_check.js` (entry dfs-150-easy): the simple 4-step builder at phone width, a 150-lineup build, the
  download, saving 150 lineups in parts and reading them back after a reload, a save that fails at its last write,
  More options, a Showdown double-up, a wide screen, and the 150 build with the processor slowed four times. The
  stand-in database keeps documents in the script, refuses any over 256,000 bytes and can fail a write. What each
  step should offer is worked out in the check from the data files. Needs `HTML`, `DATA` and `OUT`; `FLOWS=a,b,...`
  runs some of it. It does not test a real phone, the real database, or whether the lineups are good.
