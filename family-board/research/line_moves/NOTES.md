# Queue entry: game line moves (Dec 7 2026). Ready, not live.

Base: live Version 232 (artifact 6vni4HxfKfykT45J3F5SoD, version 1796663535-a751), i.e. the source published with it under src/. Nothing else from earlier entries is needed.

## What it does
When a game's total or spread differs from the line the projections were made with, that game's players are adjusted.
- The newer line comes from the odds feed (only a line captured AFTER dfs.json generated_at, DraftKings book first, same week), switch "Use newer lines from the odds feed", on by default; or from a total/spread typed for a game (always applied, wins over the feed).
- Each adjusted player gets a flag: "Line moved (total 51.5, SEA by 6.5 to total 47.5, SEA by 6.5): counted at 94% (x before)".
- Build page, slate step: a folded line "Game lines: ..." under "Bad weather", same style as the injury/weather lines (Adj). Tap "Lines" to see each game's line and type your own.
- Only the app's own projection changes; a number from an uploaded projection file is left alone.

Rate per point (the app model's own sensitivity, re-projecting 2023-2026 player-games walk-forward), capped at 75% to 125%:
- +1 point of game total: QB +1.57%, WR +0.96%, TE +1.05%, RB +0.78%, K +0.06%, DST -1.77%
- +1 point a team is favored by: RB +1.10%, QB +0.96%, WR +0.63%, TE +0.60%, K +1.03%, DST +2.57%

## Tests and numbers
- Reality check (2023-2026, 15,715 skill player-games), actual / projected by team implied total: 17 or less 0.97, 17-20 1.01, 20-23 1.02, 23-26 1.01, 26-29 1.06, over 29 1.05. The model already leans the right way and, if anything, moves too little, so these rates are conservative.
- Direct check where opening lines were saved (2026 Weeks 11-12, DraftKings, live odds_feed_history.json): 22 games moved 1+ point, 456 player-games. Typical miss 4.86 points using the opening line vs 4.84 using the closing line. Small but in the right direction; a 1-point move changes a receiver about 1%.
- DAL at SEA (Dec 7), typing total 47.5: Darnold and Dak -6.3%; JSN, Lamb and Pickens -3.8%; Charbonnet -3.1%; 23 players changed. Adding SEA -9.5: Seahawks DST +14.8%, Dak -9.2%. Clearing both puts everything back.
- On the V232 base: node --test tests/line_moves.test.js 3/3, tests/dfs.test.js 67/67, tests/lib.test.js 52/52, python3 tests/test_dfs.py 48/48.
- Headless browser at 390 px (files/tests/browser_line_moves_check.js): line shows folded, typing changes the pool, Build works, no horizontal scroll, no page errors. Not clicked inside claude.ai.

## Files
New (in files/): artifact/line_moves.js, ui/src/linemoves.jsx, tests/line_moves.test.js, tests/browser_line_moves_check.js (headless check, paths are this sandbox's), research/line_moves/line_moves.py + line_moves_results.json.
Changed: changes_to_existing_files.patch (63 lines, applies cleanly with `patch -p1` from src/ on the V232 source):
- artifact/dfs.js: buildPool takes opts.lineAdj (one block, before the weather block).
- ui/src/dfs.jsx: imports linemoves.jsx and loadOddsFeed; passes lineAdj to buildPool (memo deps feed, LM.v); loads the odds feed; renders <LineMoveLine/> after <WindLine/> in SlateStep; exports Adj and sw (used by linemoves.jsx).
built_page_index.html: page built from V232 source + this entry (test only).

## For the merge
The odds feed refresh and the DFS projections refresh run separately; a feed line counts only when captured after dfs.json generated_at. The research script needs the nflverse cache (CACHE=...), research/dfs_model.py, and the odds history file (FEED_HIST=...).
