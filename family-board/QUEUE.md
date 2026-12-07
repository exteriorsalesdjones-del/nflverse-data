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

Version 232, published Dec 7 2026, 12:12 PM ET, built from commit `0884b44`.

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
