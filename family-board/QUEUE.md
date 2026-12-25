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

The page is the build from commit `cbb9be6`, published as Version 301 (version id `1797788401-c426`) on Dec 20 2026,
about 12:40 PM ET, on the owner's "Push and publish". It holds entries 1 to 12 below and the game tags.

Merged and waiting for the owner (Dec 25 2026): entry 13, `queue/dfs-150-easy`, on commits `b00db2d` and `4659136`
and the record commit after them. Not pushed, not published. The building session should start its next change from
the newest commit on the branch once these are pushed.

Before that the page was the build from `982fbbf` (Version 265, version id `1797212701-44e4`, Dec 13 2026, about
8:45 PM ET). Version 267 (version id `1797217956-2eb7`, Dec 13) replaced the copies of `docs/DFS.md` and
`docs/METHOD.md` inside the app. The last version before 301 (`1797786588-51cb`, the 12:05 PM ET refresh of Dec 20)
still had the page of Version 265, by its hash, so nothing between them changed page code.

**Building session:** start the next change from the newest commit on the branch. The live source copies were sent
from `2f6265e` for the files entry 12 touched (the page code is the same there as at `cbb9be6`; that commit added the
`docs/METHOD.md` section) and match `b7aa71b` for the rest (65 of 65 compared on Dec 20 before the publish).

## Built by the publishing session (not queue entries)

- **Game tags: division game and must win** (Dec 13 2026, at the owner's request). **Published** Dec 13 2026, about
  5:37 PM ET, as Version 261 from commit `d2032dc`, on the owner's "Push and publish". A "Division game · AFC East"
  label and a "Must win · TEAM" label on each game (Home, Pick Hub, Lines, Props), with a "Game tags" section in
  "How this works". Labels only: no chance, projection, price or pick changes.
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
  - **Told to the owner before publishing:** the must-win tags appear only after the first refresh that follows the
    publish (until then the page shows division tags only); the publish changes what the hourly refresh writes into
    two data files; the scheduled task itself is not changed.
  - **Publish check (Dec 13):** the live page and the 20 source copies sent with it have the same checksums as the
    build and the files at `d2032dc`; 273 files; the database rules (11) and the permissions are unchanged; no data
    file was sent. (The publish was labelled "Version 236: game tags" by mistake; the version list numbers it 261.)
  - **First refresh after the publish (the 6:05 PM ET run, read at about 6:11 PM ET):** it ran the new step and
    reported no problem (`health.problems` is empty). `games.json` has `division` on all 272 games; `slate.json` has
    `must_win` on all 15 Week 14 games and the `race` block (10,000 runs). Three games carry a division tag (NO @ CAR,
    LAC @ LV, LA @ SF) and one team a must-win tag (HOU at WAS: 11.2% to make the playoffs with a win, 1.8% with a
    loss). The refresh left the page itself as published.
  - **Not tested in the real app:** the page inside claude.ai.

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

### Entries 6 to 11, read together on Dec 13 2026

- **Read from:** test copy version `1797198721-9ffd` (Dec 13), six folders under `queue/`. The building session's own
  list numbers them 5 to 9 and calls `low-score` "entry 7" in its notes; here they are 6 to 11, in the order they
  were merged.
- **Merged onto:** commit `d2032dc` (live Version 261, which has the game tags). Each entry is one commit, so any one
  can be taken out without the others, except that entry 8 needs entry 7.
- **Published** Dec 13 2026, about 8:45 PM ET, all six together, as Version 265 (version id `1797212701-44e4`) from
  commit `982fbbf`, on the owner's "Push and publish". Sent: the page and 30 source copies, 19 of them new files.
- **Publish check (Dec 13):** just before publishing, the live page and the source copies about to be replaced were
  compared with the repo and matched. After it: the live page holds the build byte for byte; the 30 source copies,
  read back, equal the files at `982fbbf`, and so do two of the refresh's files read back beside them
  (`build_data.py`, `race.py`, not sent); 292 files (273 before); the database rules (11), the permissions and the
  runtime version (0.2.96) are unchanged; no data file was sent (`data/meta.json` is the 8:05 PM ET refresh's, the
  same before and after).
- **The refreshes after the publish (Dec 13):** the 9:05 PM ET run started, read the games file and downloaded its
  files, then stopped after 17 seconds on the account's 5-hour usage limit (it reset at 9:40 PM ET), before building
  or publishing. It wrote nothing; the app kept the 8:05 PM ET data for an hour longer. The 10:05 PM ET run finished
  and published as Version 266: no problems (`health.problems` is empty), the game tags worked out (3 division
  games, HOU must win), no new kickoff snapshot (13 existing ones left as they were), and the page left byte for
  byte as published. The limit is the account's, so heavy work in either session during a game window can stop a
  refresh; that day's merge and test runs are the likely reason it ran out.
- **Doc copies republished (Dec 13, about 10:13 PM ET, Version 267, version id `1797217956-2eb7`)**, on the owner's
  second "Push and publish": only the copies of `docs/DFS.md` and `docs/METHOD.md`, one section title each. Check:
  both copies, read back, equal the repo; the page and `data/meta.json` are byte for byte what the 10:05 PM ET
  refresh left; the database rules (11) and the permissions were carried forward.
- **Tests on the final build of all six (commit `b6deb8d`, Dec 13):** `node --test tests/*.test.js` 147 of 147 (3
  new); `tests/test_dfs.py` 48 of 48; the `unittest` suites (23) and `tests/test_grade.py` pass; `tests.test_race`
  22 of 22. Browser checks: build-all-risk 31 of 31, low-score 21 of 21, notes 32 of 32, game tags 39 of 39, tracker
  48, late swap 57, limits 35, line moves 24, smoke 14, tabs 7, the twelve older checks 225 in all. The merge check
  gave 37 of 38 (next point).
- **One standing check failed and was rewritten, not the app.** `browser_merge_dec7_check.js` pressed Bolder and then
  Safer on the first Build all card and expected both to swap the lineup. With the two new boxes ticked, two of the
  three lineups are the lead-back and the low-scoring one, and on the Dec 7 data the lineup Bolder swaps in for the
  first card is also the highest-floor one left, so Safer answers "No safer lineup left that stays apart from your
  other contests." That follows the Bolder / Safer rule, which the entries do not change (with either box unticked
  both presses swap as before). The step now asks that a press either swaps and says so, or changes nothing and says
  none is left, and that Safer swaps on one of the cards: 39 of 39.
- **Each entry's notes** are kept as the building session wrote them: `research/multi_contest/NOTES_build_all_risk.md`
  and `NOTES_low_score.md`, and `research/research_notes/` for the four notes.
- **Not tested in the real app:** the page inside claude.ai; reading a payout screenshot; a real Sunday with fresh
  prices arriving while the page is open.

### 6. `queue/twoplus-note` (notes: `NOTES.md`) — Published

- **What it holds:** one sentence, "2+ TD prices have paid back far less than anytime prices for the same players
  this season (Weeks 10 to 13).", on the Week tab's 2+ TDs view and under each 2+ TD leg on the bet slip. No number
  changes.
- **Built on:** `ui/src/views.jsx` as it was in Version 235. **Merge:** commit `606063a`; the patch applied with
  offsets only (the game tags had moved lines, not the two places it touches). Taken as written.
- **Checked:** `browser_notes_check.js` part A (7 checks): shown on the 2+ TDs view only; on the bet slip under the
  2+ leg only; the leg's chance, price and value unchanged.
- **To tell the owner:** the finding is the research routine's (its log, Dec 6 and 7: Weeks 10 to 13, same player and
  book). It was not run again at the merge. The sentence names Weeks 10 to 13 and will read as dated later in the
  season unless the routine updates it.

### 7. `queue/build-all-risk` (notes: `NOTES.md`) — Published

- **What it holds:** in "Your contests tonight", Build all picks each single-entry contest's lineup by its Safer /
  Balanced / Bold chip (it used to pick every one for prize money back); one alert names the contests whose payout
  has not been read; a checkbox, ticked to start with, always includes the favorite's lead running back at captain
  with that team's kicker and defense (Showdown, two or more single-entry contests); each lineup's line shows how
  often it cashed in the test runs; tonight's checklist also names regulars the missed-games rule left out.
- **Built on:** live Version 235's `artifact/dfs.js`, `ui/src/tonight.jsx`, `tests/dfs.test.js`. **Merge:** commit
  `3bc7be3`; the patch applied with no offset. Code, numbers and defaults taken as written. New files taken as
  written: `research/multi_contest/risk_replay.js`, `risk_sum.js`, `risk_replay_rows.jsonl`.
- **Changed on the way (commit `b6deb8d`):** the entry makes `buildForContests` go by the chips unless told
  otherwise, and the Build step's "One lineup for each of my contests" calls the same function. Its notes describe
  the change for Build all only. On the Build step it meant picks by chips that step does not show, and one "No
  payout read" warning per contest after every build, pointing at a payout button that step does not have. That
  one call now passes `byRisk: false`, so the Build step builds exactly as the live app does (the same six lineups
  on the Dec 7 Showdown, old build against new).
- **Left out:** the entry's headless browser script (written for the building session's folders). Replaced by
  `research/experiments/browser_build_all_risk_check.js` (31 checks).
- **Checked:** `tests/dfs.test.js` 69 of 69 with this entry (2 new). The browser check: the alert and a typed payout;
  the checkbox shown, ticked and hidden when it should be; the lead-back captain is a running back on the favorite by
  the slate file and the game's implied points, with that team's kicker and defense; captains differ; the box
  unticked removes the lineup; Bolder still works; a Classic slate; the checklist names Emanuel Wilson (Dec 7 data)
  and Bijan Robinson (Week 12 data) from the projection file.
- **The replay, run again here:** all 24 past Showdowns in the repository's archive, all four ways, with the merged
  code: every row is identical to the building session's saved rows (96 of 96), and they add up to the table in the
  notes.
- **Nine slates the entry never saw** (the Week 14 Showdowns that had finished by the evening of Dec 13; same
  contests and assumptions, $396 in fees, any one slate capped at $200): as it is live $504 and 17 cashes of 54;
  by chip $488 and 17; by chip + lead back $411 and 12. Rows and the summing script: `research/multi_contest/`,
  files `dec13_*`.
- **To tell the owner:**
  1. No edge is proven. In the replay (24 past Showdowns, the six contests of Dec 7, an assumed field, four of six
     payout tables estimated) going by the chips cashed about as often and returned a little less: $722 against $925
     with any one slate capped at $200. With the lead-back lineup: $761. On the nine new slates this entry alone
     also returned less than today's Build all ($411 against $504).
  2. Build all now gives different lineups than it did, by default, from the first build after publishing. The
     lead-back box can be unticked; the chip rule has no switch on the page.
  3. A contest with no payout read gets its chip from the field size alone. The alert says so.
- **Still open for the building session** (not changed): warnings say "favourite's" where the page says "favorite's";
  the alert points at "(Payout)" but the buttons are "Read payout screenshot" and "Type payout"; Build all goes by
  the chips on Classic slates too, and the replay is Showdown only; whether the Build step should follow the chips
  (then it needs the chips and a payout box there); Bolder or Safer pressed on the lead-back card (or the
  low-scoring one, entry 8) swaps that lineup out and its tag goes, and the message does not say so.

### 8. `queue/low-score` (notes: `NOTES.md`) — Published

- **What it holds:** a second checkbox in "Your contests tonight", ticked to start with (Showdown, three or more
  single-entry contests): always include one lineup for a close, low-scoring game, with a kicker or a defense at
  captain and both defenses. If it cannot fit with a different captain in each contest it is left out with a
  warning, before the lead-back lineup.
- **Built on:** entry 7. **Merge:** commit `5de8c5f`; the patch applied with no offset. Taken as written, with
  `research/multi_contest/low_replay.js`, `low_sum.js`, `low_replay_rows.jsonl`.
- **Left out:** the entry's headless browser script. Replaced by `research/experiments/browser_lowscore_check.js`
  (21 checks).
- **Checked:** `tests/dfs.test.js` 70 of 70 (1 new). The entry's notes report 2 failing tests on the building
  session's side and say they also fail there without the change; here all 70 pass. The browser check: both boxes
  shown and ticked; one lineup marked, its captain a kicker or defense by the slate file, both defenses in it; the
  lead-back lineup still there; captains differ; each box unticked in turn; two contests (box hidden); a Classic
  slate (neither box).
- **The replay, run again here** (from the live app's archive of Dec 13, which holds its 26 slates): the baseline
  and the as-built variant are identical to the saved rows on every slate (52 of 52) and add up to the notes' table.
  The other two variants in that table (quarterbacks left out; one defense only) no longer reproduce, because the
  default they lean on was flipped to "quarterbacks kept" after their rows were saved.
- **Against Build all as it is live, on the same slates and assumed field** (run here; money back with any one slate
  capped at $200, then cashes):

  | Build all | the 26 slates | 9 slates the entries never saw | all 35 |
  |---|---|---|---|
  | As it is live | $861, 32 of 156 | $504, 17 of 54 | $1,365, 49 of 210 |
  | Entry 7 alone (chip + lead back) | $810, 35 of 156 | $411, 12 of 54 | $1,221, 47 of 210 |
  | Entries 7 and 8 as built | $1,229, 41 of 156 | $408, 15 of 54 | $1,637, 56 of 210 |

  Better than today's on the slates it was built on, worse on the nine that came after. Slate by slate over the 35:
  more money back on 20, less on 14, the same on 1; one slate (WAS @ TEN, Week 13) is $187 of the $272 difference.
- **To tell the owner:**
  1. Small sample, no edge proven: 26 past Showdowns, assumed field. As built: $1,229 against $810 with any one slate
     capped at $200, 41 cashes against 35 of 156; the low-scoring lineup itself cashed on 4 of 26 slates. On the nine
     slates that came after, the new default returned less than Build all does today ($408 against $504, 15 cashes
     against 17), and the low-scoring lineup cashed on 1 of 9.
  2. With three contests and both boxes ticked, two of the three lineups are the lead-back and low-scoring ones, and
     only one is picked freely.
- **Still open for the building session** (not changed): the setting name reads backwards (`LOW.qb: false` means
  quarterbacks are kept); `low_replay.js` run today no longer gives the saved rows for its `low` and `low1dst`
  variants, because the default it leans on was flipped after they were saved (see above).

### 9. `queue/model-only-tag` (notes: `NOTES.md`) — Published

- **What it holds:** a "Model only" tag on a Week tab player row when the model + price blend covers the position
  (RB, WR, TE), the game has not started and no sportsbook price is under 2 hours old. Then the chance shown is the
  model's alone. No number changes.
- **Built on:** `ui/src/views.jsx` as in Version 235. **Merge:** commit `50bbc5d`; one-line offset. Taken as written.
- **Checked:** `browser_notes_check.js` part B (12 checks), with the page's clock set to four times: every row's tag
  compared with what the script works out from the slate and the feed (70 rows Sunday morning, 70 half an hour after
  a pull, 240 on Thursday night with one game under way); no quarterback tagged; fresh-priced rows not tagged; rows
  of a started game not tagged; the player sheet agrees; no tag when the blend is switched off.
- **To tell the owner:** prices are pulled about an hour before each kickoff window, so for most of the week every
  running back, receiver and tight end row carries the tag (on the Dec 13 data, 66 of 70 rows on Sunday morning).
  The app's own grades agree that the price has been the better guide (lower is better; Weeks 10 to 13: log loss
  0.4868 for the model, 0.4806 for the price; on the live file of Dec 13, Weeks 10 to 14: 0.4919 and 0.4843). The
  explanation is a hover text, which a phone does not show.

### 10. `queue/props-age-note` (notes: `NOTES.md`) — Published

- **What it holds:** a yellow note at the top of Lines > Props when the newest prop prices are over 2 hours old and
  a game is still open: "These prices are from 3 days ago. Prop prices are pulled about an hour before each kickoff
  window, and the pregame ones have been the better guide. ..." No number changes.
- **Built on:** `ui/src/props.jsx` as in Version 235. **Merge:** commit `282cd4b`; one-line offset. Taken as written.
- **Checked:** `browser_notes_check.js` part C (8 checks): shown Sunday morning with Thursday's prices, with the age
  worked out from the props file; not shown 31 minutes after a pull; shown at 2 hours and 1 minute; not shown once
  every game has kicked off.
- **To tell the owner:** "the pregame ones have been the better guide" is the research routine's finding (Weeks 12
  and 13, 446 props with two pulls). It was not run again at the merge. The note shows for most of the week.

### 11. `queue/marker-caption` (notes: `NOTES.md`) — Published

- **What it holds:** the player sheet's "Above fair" caption drops "(the book pays clearly more than fair odds)" and
  gives the marker's own graded record from `grades.json`. With no record loaded it says "Marked players have scored
  about as often as the price said, not as often as the model said."
- **Built on:** `ui/src/views.jsx` as in Version 235. **Merge:** commit `9d41bc5`; offsets only. Taken as written.
- **Checked:** `browser_notes_check.js` part D (5 checks): the sentence equals what the script works out from the
  grades file under test (the Dec 7 file: 21 of 94, price about 18, model about 24); the old words are gone; the
  fallback shows when the grades file has no betting record. Worked out by hand from the live grades file of Dec 13
  (graded 6:08 PM ET), the caption would read: "Since Week 10, marked players scored 24 of 133 times; the price said
  about 24, the model about 32."
- **To tell the owner:** the caption reads the live grades file, so its numbers change as weeks are graded. The
  fallback sentence is fixed wording and would stay even if the record turned.

### 12. `queue/game-sim` (notes: `NOTES.md`; number 15 in the test copy's own list) — Published

- **Published:** Version 301 (version id `1797788401-c426`), Dec 20 2026, about 12:40 PM ET, on the owner's "Push and
  publish"; the three commits were pushed first. Sent: the page built from `cbb9be6` and 17 source copies
  (`ui/src/views.jsx`, the engine, its tables, its test, `docs/METHOD.md`, the two new checks and the experiments
  README, and the ten files of `research/game_sim/`). The database rules were carried forward unchanged (11). Read
  back: the built page is inside the live page whole; `views.jsx`, the engine, the tables and one research copy are
  the same as the repo; `data/slate.json` and `refresh/build_data.py` are as they were. The other twelve copies were
  sent in the same call and not read back one by one. The page was not opened inside claude.ai by this session.

- **What it holds:** on the bet slip, two or more legs in the same game are priced from a play-by-play simulation of
  that game (10,000 games, run in the page) in place of multiplying them as unrelated. New files
  `artifact/game_sim.js` and `artifact/game_sim_params.json`; one patch to `ui/src/views.jsx`. No data file, refresh
  step or database field changes. Saved slips still store the multiplied chance.
- **Base check (asked for by the owner):** the entry names live version `1797782977-ef22` as its base. That version
  can't be opened any more (the live app was at `1797786588-51cb` after the 12:05 PM ET refresh). What could be
  checked: the live copy of `ui/src/views.jsx` has the sha256 the notes give for the base (`c2bef8c8...`) and is the
  same as the repo's at `b7aa71b`; 65 of 65 live source copies compared are the same as the repo; the live page's
  hash is the one recorded for Version 265. The patch then applied with no offset and gave the sha256 the notes give
  (`a2640d8e...`).
- **Merge:** commit `4f1dfd7`, the entry as delivered. The engine and the tables are unchanged (sha256 `6a28a253...`
  and `0afa1524...`, as in the notes). In `research/game_sim/backtest.js` and `calib_shock.js` the path to the engine
  was pointed at the repo copy; nothing else in the research scripts changed.
- **Changed at the merge:** commit `cbb9be6`. The line under the headline said "In 2026 testing it wasn't closer than
  multiplying for this mix of legs" for every same-game mix the headline doesn't use. The backtest has results for
  only three of those: two touchdown scorers (teammates or opponents), three teammates, and a spread or moneyline
  with the total. For anything else (a 2+ touchdown leg, a prop, a touchdown with the other team's spread and the
  total, three touchdowns across both teams) the line now reads "This mix of legs wasn't tested on 2026 games, so
  the chance above doesn't use it." A spread or moneyline with the total gets its own wording. No number changed.
- **Left out:** the entry's browser script (it needs two packages this repo doesn't use) and its screenshots.
  Replaced by `research/experiments/browser_game_sim_check.js`. The built page named in the notes is not in the
  entry; the page was built from source here.
- **Checked:**
  - `tests/game_sim.test.js` 8 of 8; `node --test tests/*.test.js` 155 of 155 (8 new); `tests/test_dfs.py` 48 of 48;
    the `unittest` suites (23) and `tests/test_grade.py` pass; `tests.test_race` 22 of 22.
  - `browser_game_sim_check.js` 70 of 70 on the live data of Dec 20 (ATL at WAS, clock at 10:00 AM ET). Seven shapes
    the headline uses, three tested and not used, three not tested, one slip with no same-game legs. In each, the
    page's simulated chance equals what the engine gives in node on the same slate file, to the tenth of a percent
    (example: Croskey-Merritt touchdown with over 43.5, 23.3% against 19.3% multiplied; with the under, 15.2%). The
    multiplied chance, the tag, the note, the missing "per unit" line, no sideways scroll at 390 and 1280, no page
    errors, nothing written to the database, and the simulated chance going away when a leg is taken off.
  - `old_new_pages_compare.js`: the old build and the new build on the same data with the clock stopped. All 19 pages
    at 390 and 1280 with an empty slip, and four pages with single legs from two games on the slip: 46 of 46 read
    the same.
- **The backtest, run again here** (`research/game_sim/rerun_dec20_results.json`, `rerun_dec20_score.txt`): inputs
  rebuilt with the entry's `build_inputs.py` from public nflverse files downloaded Dec 20 and the live app's
  `data/predictions.json`, then the entry's `backtest.js` and `score.py`. 210 games (211 are finished; `2026_10_WAS_NYG`
  has no saved pregame chances and is left out; three Week 15 games are in). All 17 shapes have the same number of
  combinations, the same hit rates and the same pass or fail as the entry's saved results; the largest difference in
  gain is 0.05 per 1,000. The ten shapes the headline uses pass; the seven it doesn't use don't.
- **Not tested here:**
  - the league tables were not fitted again (`fit_params.py` needs three more seasons of play-by-play);
  - the page inside claude.ai, and on a real phone;
  - the standing browser checks in this folder: they need data folders from Dec 7 and Dec 13 that this session no
    longer has. The old-against-new comparison above stands in for them;
  - against a sportsbook's same-game price: none were collected, by the notes.
- **To tell the owner:**
  1. The page stops responding while a game is simulated: about 0.7 seconds here at full speed, 3 to 4 seconds with
     the processor slowed four times to stand in for a phone. It happens once per game on the slip (the result is
     kept, so changing legs in that game afterwards takes a few milliseconds). A "Simulating the game" line shows
     first.
  2. Each simulated game keeps about 3 MB in the page until it is reloaded (39 MB for all 13 games open on Dec 20),
     and a line move makes a new one without dropping the old.
  3. The evidence is one season: 210 games, and 2026 overs hit about 54%. A touchdown with the over came out about
     1.25 times the multiplied chance in the simulation and happened about 1.4 times as often. The narrowest pass is
     a touchdown with the scorer's team's spread and the under (+0.7 per 1,000, interval +0.2 to +1.1).
  4. The backtest used who actually played, and usage shares worked out by the research script, not the shares in the
     app's slate file.
  5. The test copy's queue list has five more entries that were not asked for and not picked up: `dk-out-backup`,
     `sim-td-prices`, `bankroll`, `prop-proj`, `team-ratings`. `bankroll` also patches `ui/src/views.jsx`; its notes
     say the two apply in either order, which was not checked here.
- **Still open for the building session** (not changed): the simulation runs on the page's main thread; the kept
  results are never dropped and are not rebuilt when a refresh changes usage shares without changing who is listed;
  `docs/METHOD.md` got a section written here, to be checked against the notes.

### 13. `queue/dfs-150-easy` (notes: `NOTES.md`) — Merged and tested, waiting for the owner

- **What it holds:** up to 150 lineups in one build (20 before), and a simple 4-step builder that is now the first
  thing on the DFS Build page, with the whole builder as it was behind "More options". Saved lineups past one
  database document's share are kept in several documents. Patches `artifact/dfs.js`, `ui/src/dfs.jsx`,
  `ui/src/dfs_ux.jsx`, `ui/src/store.js`, `tests/dfs.test.js`. No data file, refresh step or database rule changes.
  `docs/DFS.md` has the full account in its last section.
- **Base check:** the notes name live version `1797826162-7d7d`. The live app was at `1798211414-d041` when this was
  picked up (hourly refreshes since). The five files the patch changes, and `ui/src/views.jsx`, are the same in the
  live source copies as in the repo at `532f17c`, and the repo's built page is inside the live page whole. The
  patch (sha256 `b5c053fa...`) applied with no offset.
- **Merge:** commit `b00db2d`, the entry as delivered, with its four research scripts in `research/dfs_150/`.
- **Changed at the merge:** commit `4659136`.
  1. A save of 150 lineups that failed partway lost lineups nobody removed (reproduced before changing anything:
     150 saved, 5 removed, the last write failed; after a reload the 5 were back and 5 others were gone). Two sets
     of part documents now take turns, so the previous save stays whole until the new one's last write lands; saves
     run one after another. `tests/dfs_save.test.js` is new: 8 tests, 4 of which fail on the entry as delivered.
  2. The results tracker would have refused every DraftKings history file once 150 lineups were saved (it measured
     the lineups too). It now measures what has to sit beside them.
  3. Under More options the Lineups menu had lost 11, 13, 14 and 16 to 19 for contests that allow more than 20; the
     live page offers every number to 20, and so does this again.
  4. Wording: for sets over 20 the "Builder's pick" note counted a 20-lineup plan and did not say the ways of
     building were compared at 20 lineups; "about a minute on a phone for 150" was not measured and now reads
     "a couple of minutes".
  5. The research scripts take the engine and data folder from the environment.
- **Left out:** the entry's `built_page_index.html` (the page was built from source here).
- **Checked** (live data of Dec 25 2026, 11:08 AM ET):
  - `tests/dfs.test.js` 71 of 71; `tests/dfs_save.test.js` 8 of 8; `node --test tests/*.test.js` 164 of 164;
    `tests/test_dfs.py` 48 of 48; the `unittest` suites 23; `tests/test_grade.py` passes; `tests.test_race` 22 of 22.
  - `research/dfs_150/same_picks.js`: sets of 5 and 20 lineups are the same lineups before and after the entry, 16
    of 16 builds (the notes' "same picks exactly", confirmed).
  - In node, 150 lineups: Classic Main 3.9 s by styles, 15.8 s with "Builder decides"; Showdown 1.9 s and 4.2 s; all
    different; lock in 150 of 150, excluded player in none, a 20% player in 30, nobody else above 60 of 150.
  - The smaller candidate count on Classic sets over 20, three seeds at 150 on the Main slate: about 3 times faster
    (12.3 to 13.8 s against 3.9 to 4.3 s); at least one lineup in the top 1% within 1.4 points either way; average
    projection 0.5 to 0.8 points lower; average chance to cash about 1 point lower. In line with the notes.
  - `research/experiments/browser_dfs150_check.js` 48 of 48 (phone width, stand-in runtime): the four steps and what
    each offers, the cost line, Must have and Leave out, a 150 build (17 to 19 s at full speed; 121, 130 and 152 s
    with the processor slowed four times), the download (150 different lineups), saving in 3 documents and reading
    150 back after a reload, a failed save leaving all 150, More options, a 17-lineup Showdown double-up, a wide
    screen. No page errors; only the person's own lineup documents were written.
  - `old_new_pages_compare.js`: 44 of 46 page views read the same as the live build; the two that differ are the
    Build page at both widths, which is the change.
- **Not tested:** a real phone; the page inside claude.ai; the real database (three writes of about 470 KB for 150
  saved lineups, sent again on every change to a saved lineup); two devices saving at once; FanDuel at 150; late
  swap for all and "Your contests tonight" with 150 saved; a DraftKings upload of 150 rows; whether 150 lineups do
  better in real contests than fewer.
- **For the owner:**
  1. The Build page opens on the four steps. Everything that was there is under "More options", which stays open on
     a device once opened.
  2. The first contest offered is the biggest-prize one with an entry of $25 or less. On Dec 25 that was the $25
     Millionaire, where 150 lineups cost $3,750; the page shows the cost before building. The app enters nothing on
     DraftKings.
  3. The simple Build lets the builder decide how to build. Over 20 lineups it compares the ways of building with 20
     lineups each and builds the winner in full; the ways are not compared at full size.
  4. If the page is ever put back to an older version, a set saved in parts shows only its first part until the
     newer page is back. Nothing is deleted by that.
  5. The test copy's queue list has other entries that were not asked for and not picked up. Its notes say
     `sim-td-prices` now needs a hand merge with this entry in `ui/src/dfs.jsx`, and `bankroll` applies after it.
- **Still open for the building session** (not changed): a page that cannot read the saved lineups shows none, and a
  save from that page replaces what is stored (so before this entry too; reading parts adds reads that can fail);
  on a phone the Must have and Leave out buttons wrap onto two lines; the section written in `docs/DFS.md` is to be
  checked against the notes.

