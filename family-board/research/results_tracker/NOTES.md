# Results tracker (queue entry 4, Dec 7 2026)

Base: live Version 232 **plus queue entries 1 to 3** (line-moves, exposure, late-swap). Apply those three first: the patch's context in dfs.jsx sits next to their imports, and tracker.jsx imports `limitsArg` from limits.jsx (the exposure entry). Not published anywhere but the test copy.

## What it does

The app already had three separate records. This entry builds on them rather than replacing any:

- Pick Hub > Results (ResultsDashboard + Scoreboard): family TD picks, game picks and slips. Unchanged.
- Lines tab: the value-tag tracker (`S.oddsFeed.value_log`, `FB.valueSummary`). Unchanged.
- DFS > Results: projection report card and the learning box. Unchanged.

New:

1. **DFS > Results: "Results tracker" section** (above the report card). Every lineup saved in the app, graded with real points from `dfs_results.json` (the existing `DFS.gradeLineup`), plus money:
   - Money comes from the DraftKings contest history file (My Contests, History, Download), read with "Read my DraftKings history file". NFL rows only. Each history entry is matched to an app contest by the contest ID saved with it (`siteId`), then to a saved lineup by points (within 0.51, one to one). History contests the app has no record of still count in the money total and are listed separately ("not built in the app").
   - Or type what a contest paid (for contests not in a history file yet). Fee = entry fee x lineups marked entered (or all saved, if none marked).
   - Shows: money line (in, back, net, return, share of entries that won something), lineups line (final, average points, vs projection, beat projection), week by week, **what's earning setting by setting** (lineups saved with a setting on vs off: points against projection and net money), by how the lineup was built (Safe / Upside / All in / game script / builder types), by contest type when there is more than one, and each contest. Every table says "Too few lineups to read much into yet" under 20 lineups.
   - "Export every lineup (CSV)": one row per saved lineup with week, contest, build, projected, points, fee, won, place, field and each setting on/off.
   - History is stored with the saved lineups in the user's own DFS doc (`doc.track = { history, historyAt, won }`). "Remove it" clears the history file.
2. **Settings stamp on every saved lineup.** Both save paths in dfs.jsx and the Tonight sheet's Save all (tonight.jsx) now add `cfg: stampCfg(...)` to each saved lineup: build mode and style, and on/off for weather, prop lines, questionable players, missed-games rule, moved game lines, player limits, top-3 totals, ownership limit, rival lineups and one-RB rule. A setting that did not apply to that slate is recorded as null (not counted either way). Lineups saved before this entry have no stamp and only count in the totals, not in the setting comparison.
3. **Pick Hub > Results: a short "Results tracker" box** above the scoreboard: the value-tag record in one line, the DFS lineups in one line, and buttons to DFS results in full and the Lines tab.

Prop bets and TD picks: the family's picks and slips are graded in the existing Scoreboard; the TD model's own record stays on the TDs tab. This entry does not add a second copy of either.

## Files

- New: `files/artifact/tracker.js` (pure engine, UMD, `TRACK`), `files/ui/src/tracker.jsx` (DfsTracker, TrackerGlance, stampCfg, trackDoc).
- `changes_to_existing_files.patch` (79 lines, 12 changed): dfs.jsx (import, `cfg` on both save paths, DfsTracker on the Results page), tonight.jsx (import, `cfg` in Save all), results.jsx (TrackerGlance in both returns).
- `built_page_index.html`: V232 + entries 1 to 4 built together.
- Tests: `files/tests/tracker.test.js` (node --test), `browser_tracker_check.js` and `browser_tracker_stamp_check.js` (Playwright; paths point at this workspace, adjust before running), fixtures in `files/tests/fixtures/results_tracker/` (seeded mock, seed builder from Week 12 results, a made-up history file).

## Tests (Dec 7)

- Unit: tracker 5 of 5; all others still pass on the combined source (dfs 67, lib 52, limits 6, line moves 3, late swap 5).
- Browser at 390 px on the combined page, seeded with 6 saved lineups from Week 12 games (real points) and one for tonight's DAL @ SEA: glance shows on Pick Hub > Results; reading the history file gives 4 entries in 3 contests, +$4.00, 3 lineups matched, the Milly Maker listed as not built in the app; typed winnings and Remove it work; CSV exports 6 rows; no sideways scroll, no page errors. Saving a built DAL @ SEA set records the settings stamp; those lineups show as not final yet.
- The line-moves, limits and late-swap browser checks still pass on the combined page.

## Things to know

- **The DraftKings history columns are from memory of DraftKings' download, tested only on a made-up file.** The reader accepts several column names (contest key/id, entry fee, winnings, points) and says plainly when a file is not a contest history. Check it against a real download before relying on the money numbers.
- Matching an entry to a saved lineup needs the contest ID saved with the app contest (the contest finder and Tonight sheet fill it) and points within half a point. Unmatched entries still count in the contest's money.
- No numbers until Derek saves lineups in the app and reads a history file (or types winnings). Nothing is sent to DraftKings.
- First real check: tonight's DAL @ SEA lineups grade once the game is final and `dfs_results.json` updates (the feed has the game, no score yet).
