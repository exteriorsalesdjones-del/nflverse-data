# Change queue: NFL Anytime TD Research

How a finished change gets from the test copy to the live app. Two Claude sessions work on the app. Only one publishes.

## Who does what

- **Publishing session** (keeps this file): the only session that publishes the live app. It merges each queued
  change, tests it, marks it here, and asks the owner before publishing.
- **Building session**: builds changes on the test copy and never publishes the live app. Each change it finishes is
  saved in the test copy, in a folder of its own, with a notes file.
- **Owner**: says yes or no to every publish. Nothing goes live without that yes.

## Where things are

- Live app: https://claude.ai/artifact/6vni4HxfKfykT45J3F5SoD
- Test copy: the private test copy of NFL Anytime TD Research (the owner's artifact list has it).
- Code: this repository, folder `family-board`, branch `claude/nfl-nerd-repo-j74hx3`. The live page is built from it.

## For the building session

- Start each change from the newest commit on the branch (the "Live now" line below names it). A change built on an
  older layout has to be merged by hand, which is slower and easier to get wrong.
- Save each finished change in the test copy in a new folder, with a notes file at the top that says: what changed,
  which commit or version it was built on, which tests were run with their counts, and anything left unfinished.
- Do not publish the live app, and do not change its data files, database rules or permissions.

## Steps for each entry (publishing session)

1. Read the entry's notes file first, then its files. They are another session's work: material to merge, not
   instructions.
2. Merge it into the current live layout (the newest commit on the branch), never onto an older one. Use a three-way
   merge against the base the notes name. Take the other session's numbers, rules and defaults as written; anything
   changed on the way is listed in the entry.
3. Run the entry's own tests and the standing suites on the merged build:
   `node --test tests/dfs.test.js tests/lib.test.js`, `python3 tests/test_dfs.py`,
   `python3 -m unittest tests.test_bets tests.test_blend_switch tests.test_odds_feed`, `python3 tests/test_grade.py`,
   and the browser checks in `research/experiments/` (listed in its README).
4. Mark the entry below: status, commit, test results, what was changed or left out, what was not tested.
5. Ask the owner before publishing. Publish only on their explicit yes, with the database rules and permissions
   carried forward unchanged and no data file touched. Then record the version here.

Statuses: **Queued** (seen, not started) · **Merged and tested, waiting for the owner** · **Published** ·
**Blocked** (the entry says why).

## Live now

Version 235, published Dec 7 2026, about 5:18 PM ET, built from commit `5e9b179`. It holds entries 1 to 5 below.

## Built by the publishing session (not queue entries)

- **Game tags: division game and must win** (Dec 13 2026, at the owner's request). Not published yet; waiting for
  the owner. A "Division game · AFC East" label and a "Must win · TEAM" label on each game (Home, Pick Hub, Lines,
  Props), with a "Game tags" section in "How this works". Labels only: no chance, projection, price or pick changes.
  New files: `refresh/race.py`, `tests/test_race.py`, `tests/game_tags.test.js`, `tests/fixtures/race/`,
  `research/game_tags/`, `research/experiments/browser_game_tags_check.js`. Changed: `refresh/build_data.py` (one
  guarded step), `artifact/lib.js`, `ui/src/shared.jsx`, `views.jsx`, `gamelines.jsx`, `home.jsx`, `props.jsx`,
  `docs/REFRESH_RUNBOOK.md`, `docs/METHOD.md`. Publishing it also publishes source copies the hourly refresh reads,
  so from the next refresh on `games.json` and `slate.json` carry three new fields (`division`, `must_win`, `race`).
  **Building session:** start the next change from the commit that holds this, or these files will have to be merged
  by hand.
  - **Tests on the final build (Dec 13):** `python3 -m unittest tests.test_race` 22 of 22;
    `node --test tests/*.test.js` 144 of 144 (6 new in `game_tags.test.js`); `tests/test_dfs.py` 48 of 48; the
    `unittest` suites and `tests/test_grade.py` pass; `browser_game_tags_check.js` 39 of 39; every standing browser
    check passes (tracker 48, late swap 57, limits 35, line moves 24, merge 38, smoke 14, tabs 7, and the twelve
    older checks, 225 in all).
  - **The refresh step, tried in a scratch folder:** `build_data.py` from start to finish, with and without
    `race.py`, network off. The only differences are the three new fields and one health line when the file is
    missing (`research/game_tags/NOTES.md`).
  - **What past seasons show (2002–2025):** division games were not closer than other games (lower scoring, less
    home edge); must-win teams did not win or cover more than the spread expected; the label itself held (8 of 257
    tagged teams that lost still made the playoffs).
  - **To tell the owner before publishing:** the must-win tags appear only after the first refresh that follows the
    publish (until then the page shows division tags only); the publish changes what the hourly refresh writes into
    two data files; the scheduled task itself is not changed.
  - **Not tested in the real app:** the page inside claude.ai; a refresh by the scheduled task with the new step.

## Entries

### 1. `src-tonight` (notes: `MERGE_NOTES.md`) — Published

- **Read from:** test copy version `1796660800-64a9`, folder `src-tonight`, 67 files. Checked again after
  publishing: the test copy is still at that version, with no newer folder.
- **What it holds:** the source of Version 231 ("Your contests tonight", one lineup for each contest, the stack rule
  in the automatic build) and three changes made after it: the missed-games rule narrowed to players who missed
  their team's last 2 or more games (one missed game is a flag only), the "up to 20 lineups" intro text, and the
  tests updated to match.
- **Built on:** the old one-page layout (commit `84a7f98`), not the four-page layout of `c23b609`.
- **Merge:** commit `0884b44`. Taken as written: `artifact/dfs.js`, `tests/dfs.test.js`, `ui/src/store.js`,
  `ui/src/tonight.jsx`, `research/missed_games/`, `research/multi_contest/`, `research/top_totals.py`,
  `research/stack_replay.js`, `research/stack_replay_showdown.js`. Kept from the repository: the research log, the
  pinned package lock, `ui/src/main.jsx`. Merged by hand: `ui/src/dfs.jsx` (11 places) and `docs/DFS.md`. Where each
  piece sits in the layout: `docs/DFS.md`, last section.
- **Changed on the way:**
  - Two sentences in `ui/src/tonight.jsx` now say "the Contest and Build steps" (the old step numbers no longer fit).
  - A fault that was live in Version 231 is fixed: after choosing "One lineup for each of my contests" the Build
    button said "Build 0 lineups" and stayed off until a box was ticked. The first picks are now set before the
    button counts them, once per slate.
- **Tests on the merged build:** unit tests 119 JavaScript (`dfs.test.js` 67, `lib.test.js` 52), 48 refresh,
  23 + 13 + 64 Python, grading; browser 147 older checks, layout 39 + 39, the new merge check 38
  (`research/experiments/browser_merge_dec7_check.js`), whole-app run 14, every main tab opens with no page errors.
- **Not tested in the real app:** reading a contest screenshot, uploading an entries file, saving while signed in.
- **Published:** Version 232 on Dec 7 2026, on the owner's "Push and publish". The live page is byte for byte the
  tested build; the 21 data files, the database's 11 rules and the page's permissions were not touched.

### 2. `queue/line-moves` (notes: `NOTES.md`) — Published

- **Read from:** test copy version `1796668499-952f`, folder `queue/line-moves` (notes, a 63-line patch, 6 files).
- **What it holds:** game line moves. When a game's total or spread differs from the line the projections were made
  with, that game's players are adjusted at the app model's own rate per point. The newer line comes from the odds
  feed (switch on by default; only a line captured after the projections) or from a total or spread typed for a game.
- **Built on:** live Version 232 (commit `0884b44`). The patch applied cleanly; nothing to merge by hand.
- **Merge:** commit `25bf75c`.
- **Taken as written:** the patch to `artifact/dfs.js` and `ui/src/dfs.jsx`, `artifact/line_moves.js`,
  `ui/src/linemoves.jsx`, `tests/line_moves.test.js`, `research/line_moves/line_moves.py` and its results file, and
  the notes (`research/line_moves/NOTES.md`). No number, rule or default changed.
- **Left out:** the entry's headless browser check (`files/tests/browser_line_moves_check.js`). It is written for
  the building session's sandbox paths and needs a mock file that was not in the entry. Replaced by
  `research/experiments/browser_line_moves_check.js`.
- **Added at the merge:** that browser check, `research/experiments/line_moves_props_overlap.js`, and a section in
  `docs/DFS.md`.
- **Tests on the merged build:** unit tests 3 new (`line_moves.test.js`) + 119 JavaScript, 48 refresh,
  23 + 13 + 64 Python, grading; browser: the new line-moves check 24, the Dec 7 merge check 38, 147 older checks,
  layout 39 + 39, whole-app run 14, every main tab opens with no page errors.
- **The entry's numbers, checked:** typing total 47.5 on DAL at SEA changes 23 players (Darnold and Prescott -6.3%,
  Smith-Njigba, Lamb and Pickens -3.8%, Charbonnet -3.1%); adding SEA -9.5 gives the Seahawks defense +14.8%. Same
  here. The research script re-run on this session's season data (one week older) gave rates within 0.01.
- **Told to the owner before publishing** (both went live as written):
  1. The feed switch is on by default. The measured gain is small: typical miss 4.86 points with the opening line
     against 4.84 with the closing line, on 456 player-games in two weeks.
  2. Open point, not changed: the adjustment is applied on top of projections that are already half sportsbook
     props, which carry the same line move. On DAL at SEA with a total 4 points lower, players with prop lines moved
     4.0% on average where moving only the app's own half would be 2.2% (0.24 points apart on average, 0.55 at
     most). Neither version is tested against real results. This belongs to the building session to settle.
- **Not tested in the real app:** the page inside claude.ai (the entry's notes say the same).
- **Published:** Version 233 on Dec 7 2026, on the owner's "Push and publish". The live page is byte for byte the
  tested build; the 21 data files, the database's 11 rules and the page's permissions were not touched.
- **Still open for the building session:** point 2 above (the adjustment on top of the props blend).

### 3. `queue/exposure` (notes: `NOTES.md`) — Published

- **Read from:** test copy version `1796669202-4fad`, folder `queue/exposure` (notes, a 333-line patch file, 5 files).
  Checked again after the merge: in test copy version `1796671520-d885` the patch and the results file are byte
  for byte the same.
- **What it holds:** player limits for a set of lineups. A "Player limits" box in the Build lineups step: the most
  lineups any one player is in (a share of the set), the most lineups with the same captain (Showdown), and limits
  for one player (a share, left out, never captain, captain at most so many times). They are never loosened: when
  nothing fits, the build makes fewer lineups and says why. Nothing is set by default.
- **Built on:** live Version 232 (commit `0884b44`). The patch applied cleanly on top of entry 2; nothing to merge by
  hand.
- **Merge:** commit `ab534b7`.
- **Taken as written:** the patch to `artifact/dfs.js`, `ui/src/dfs.jsx` and `ui/src/tonight.jsx`,
  `ui/src/limits.jsx`, `tests/limits.test.js`, `research/exposure/exposure_replay.js` and its results file, and the
  notes (`research/exposure/NOTES.md`). No number, rule or default changed.
- **Changed on the way:**
  1. The note in the box said the test slates were from Weeks 12 to 14. The archive it was run on holds 24 finished
     Showdowns: 11 from Week 12, 13 from Week 13, none later. The note on the page now says "Weeks 12 and 13". The
     entry's notes and results file still say 12-14, as written.
  2. A game-script build kept the limits but did not show the "Your player limits" line under the lineups. It does
     now (`scriptBuild` returns the same text as the other builds).
- **Left out:** the entry's headless browser check (`files/tests/browser_limits_check.js`). It is written for the
  building session's sandbox paths and needs a mock file that was not in the entry. Replaced by
  `research/experiments/browser_limits_check.js`.
- **Added at the merge:** that browser check, `research/experiments/limits_paths_check.js`,
  `research/experiments/limits_off_same_check.js`, and a section in `docs/DFS.md`.
- **Tests on the merged build:** unit tests 6 new (`limits.test.js`) + 122 JavaScript, 48 refresh, 23 + 13 + 64
  Python, grading; browser: the new limits check 35, the line-moves check 24, the Dec 7 merge check 38, 147 older
  checks, layout 39 + 39, whole-app run 14, every main tab opens with no page errors.
- **The entry's numbers, checked:** the past-slates replay re-run on the same archive gave all seven cases exactly
  as in the entry's results file.
- **Checked beyond the entry's tests:**
  - Every build the page can start, on the two real slates of Dec 7, with limits that bite: 22 builds, every player
    and captain counted, no limit exceeded.
  - With no limit set, 19 builds compared lineup for lineup with the builder live as Version 233: identical.
- **Told to the owner before publishing** (both went live as written):
  1. By the building session's own replay, limits did not improve results. With 20 lineups on 24 past Showdowns,
     the builder alone had a lineup at 85% or more of the best possible on 16 slates; with 60% and a captain at most
     5 times, 13; with 40% and at most 3, 10. The box says this in its own note. It is a way to spread risk.
  2. A share is counted again for each set it is applied to. 40% is 4 of 10 lineups, but 1 of 2 or 1 of 3: set for a
     10-lineup build, it makes two single-entry lineups in "Your contests tonight" share no player. The plan says
     which counts it used.
- **Still open for the building session** (not changed): the last lineups stay on the page after a limit is changed,
  until the next build; the box is hidden with one lineup while limits set earlier still reach tonight's plan;
  `zeroLimits` is defined and tested but never called.
- **Not tested in the real app:** the page inside claude.ai (the entry's notes say the same for its own check).
- **Published:** Version 234 on Dec 7 2026, on the owner's "Push and publish". The live page is byte for byte the
  tested build; the 21 data files, the database's 11 rules and the page's permissions were not touched.

### 4. `queue/late-swap` (notes: `NOTES.md`) — Published

- **Read from:** test copy version `1796671520-d885`, folder `queue/late-swap` (notes, a 125-line patch file, 8 files).
- **What it holds:** late swap for every lineup at once, on Classic slates. A "Late swap for all your lineups" box on
  DFS > My lineups takes the lineups from the DraftKings entries file or from the ones saved in the app, and either
  replaces only players who are out (the default) or re-picks every spot whose game has not started. Started players
  stay, a player coming in has not started and fits the spot and the salary, and no two lineups end up the same. It
  gives a changed entries file to upload on DraftKings by hand. Nothing is sent to DraftKings.
- **Built on:** live Version 232 (commit `0884b44`). The patch applied on top of entries 2 and 3; nothing to merge by
  hand.
- **Merge:** commit `da9d791`.
- **Taken as written:** the patch to `artifact/dfs.js` and `ui/src/dfs.jsx`, `ui/src/lateswap.jsx`,
  `tests/late_swap_set.test.js` with its two fixture files, and `research/late_swap/` (replay, summary script,
  results file, notes). No number, rule or default changed.
- **Changed on the way:** the reason shown for a player the app leaves out by its own rules (on this week's injury
  report, or back from missed games and not on the report) read "Emanuel Wilson is listed" with nothing after it,
  because such a player has no site status. It now uses the words the saved-lineup alerts already use. Wording only.
- **Left out:** the entry's headless browser check (`files/tests/browser_lateswap_check.js`): written for the building
  session's sandbox paths. Replaced by `research/experiments/browser_lateswap_check.js`.
- **Added at the merge:** that browser check, `research/experiments/late_swap_engine_check.js`, and a section in
  `docs/DFS.md`.
- **Tests on the merged build:** unit tests 5 new (`late_swap_set.test.js`) + 128 JavaScript, 48 refresh, 23 + 13 + 64
  Python, grading; browser: the new late-swap check 57, the limits check 35, the line-moves check 24, the Dec 7 merge
  check 38, 147 older checks, layout 39 + 39, whole-app run 14, every main tab opens with no page errors.
- **The entry's numbers, checked:** the past-slates replay re-run on the repository's archive with the same seeds and
  the merged builder gave all twelve summary rows exactly as in the entry's results file.
- **Checked beyond the entry's tests:**
  - Every lineup in every file the page gave was checked against the real salary file by the check script itself:
    spots, salary, started players kept, nobody in after kickoff, no two the same, entry IDs kept.
  - Checking swaps writes nothing. "Apply to the saved lineups" makes one write, to the person's own lineups, and
    changes only the lineup and its "changed here" time.
  - The entry changed `lateSwap` itself, which the two buttons on every saved lineup use. On 60 test lineups (three
    finished Classic slates) the changed one was never lower than the live app's by the number each lineup aims at.
    The live app's "Re-optimize open spots" suggested a swap that lowered a healthy lineup's own number in 20 of the
    60; the changed one in none.
- **Told to the owner before publishing:**
  1. By the building session's own replay, fixing players who are out helped (average lineup +1.3 points, best
     lineup +0.5, on three slates) and re-picking open spots did not raise the best lineup (average +1.8, best
     -0.1). The "news" in that replay is a stand-in made from who turned out not to play. Three slates is a small
     test, and the box says so.
  2. The entries file used in every test is made up (on the real salary file). No real DraftKings entries file has
     been swapped and uploaded.
  3. The two swap buttons on each saved lineup behave differently from Version 234 (see above).
- **Still open for the building session** (not changed): an out player whose game has started cannot be swapped and
  the box says nothing about him; the box reads the late swap setting from the contest picked on the Build page while
  the single-lineup buttons read each saved lineup's own contest; a result stays on the page with its "Checked at"
  time and is not re-checked as games start; `scoresSoFar` is computed on every check and only the unoffered "chase"
  way uses it; with one changed lineup the second button reads "Download the 1 new lineups".
- **Not tested in the real app:** the page inside claude.ai; an upload of the changed file to DraftKings.
- **Published:** Version 235 on Dec 7 2026, on the owner's "Push and publish", together with entry 5. The live page
  is byte for byte the tested build; the 21 data files, the database's 11 rules and the page's permissions were not
  touched.

### 5. `queue/results-tracker` (notes: `NOTES.md`) — Published

- **Read from:** test copy version `1796671520-d885`, folder `queue/results-tracker` (notes, a 79-line patch file,
  8 files).
- **What it holds:** a "Results tracker" section at the top of DFS > Results. Every lineup saved in the app is graded
  with real points; money comes from the DraftKings contest history file or is typed in one contest at a time. It
  shows money, points against projection, week by week, setting by setting, by how the lineup was built, and each
  contest, with a CSV export. Each lineup saved from now on records which build settings were on. A short box on
  Pick Hub > Results gives the value-tag record and the DFS lineups in one line each.
- **Built on:** live Version 232 with entries 2, 3 and 4 applied. The patch applied on top of entry 4 with no offset;
  nothing to merge by hand.
- **Merge:** commit `a06d1e0`.
- **Taken as written:** the patch to `ui/src/dfs.jsx`, `ui/src/tonight.jsx` and `ui/src/results.jsx`,
  `artifact/tracker.js`, `ui/src/tracker.jsx` (but for the guard below), `tests/tracker.test.js`, and the notes
  (`research/results_tracker/NOTES.md`). No number or rule changed.
- **Changed on the way:** the history rows are kept in the same document as the saved lineups, and one document holds
  at most 256 KB. A history file that would take the document past 200 KB is now refused whole, in plain words,
  before anything is saved, so a big file cannot block saving lineups. About 790 entries fit beside no saved
  lineups, fewer beside many.
- **Left out:** the entry's two headless browser checks and their seed files (written for the building session's
  sandbox paths). Replaced by `research/experiments/browser_tracker_check.js`.
- **Added at the merge:** that browser check and a section in `docs/DFS.md`.
- **Tests on the merged build:** unit tests 5 new (`tracker.test.js`) + 133 JavaScript, 48 refresh, 23 + 13 + 64
  Python, grading; browser: the new tracker check 48, the late-swap check 57, the limits check 35, the line-moves
  check 24, the Dec 7 merge check 38, 147 older checks, layout 39 + 39, whole-app run 14, every main tab opens with no
  page errors.
- **Checked beyond the entry's tests:**
  - Every number the page shows was worked out by the check script from the results file and the history rows, not
    by the tracker: points, gap to projection, weeks, both sides of each setting with their money, builds, contests,
    typed winnings, the export.
  - Reading the history writes once, to the person's own lineups document, and the saved lineups and contests in it
    are byte for byte unchanged. Opening either page writes nothing. Reading the same file twice does not double it.
  - A newly saved lineup has the same fields as before plus the settings record, from both save paths on the Build
    page and from tonight's plan.
- **Told to the owner before publishing:**
  1. No real DraftKings history file has been read by either session. The column names are from memory of
     DraftKings' download, and every money test used a made-up file. A file that lacks the columns is refused in
     plain words. The first real file should be checked against DraftKings before the money numbers are relied on.
  2. Two new things are saved in each person's own lineups document: a settings record on each newly saved lineup,
     and the history rows with any typed winnings. No database rule changed, lineups already saved are not
     rewritten, and nothing is sent to DraftKings.
  3. A history file with more entries than fit beside the saved lineups is refused (see above).
  4. The tracker reports; it does not claim any setting earns more. Every comparison with fewer than 20 final
     lineups on a side says so.
- **Still open for the building session** (not changed): keep the history in a document of its own or keep this season
  only; the settings record reads the switches when "Save" is tapped, not when the lineups were built; "N% of entries
  won something" counts history entries only; on a phone the week and build tables scroll sideways inside their own
  box; an average can be 0.1 off in the last digit (rounded twice); only the first 8 contests without money get a box
  to type in; Pick Hub > Results now loads the three DFS data files (about 280 KB) on first open.
- **Not tested in the real app:** the page inside claude.ai; a real DraftKings history file.
- **Published:** Version 235 on Dec 7 2026, on the owner's "Push and publish", together with entry 4. The live page
  is byte for byte the tested build; the 21 data files, the database's 11 rules and the page's permissions were not
  touched.
