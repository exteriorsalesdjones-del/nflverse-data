# Queue entry: exposure (player limits for multi-entry)

Base: live Version 232 (GitHub 0884b44). Independent of the line-moves entry; both patches apply together in either order (checked: line-moves then exposure applies cleanly).

## What it does
A "Player limits" box in Build lineups (shows when building 2+ lineups or one lineup per contest):
- Most lineups any one player is in, as a share (10% to 90%, shown as "40% (4 of 10)"). Rounded down, never below 1.
- Showdown: most lineups with the same captain.
- Limits for one player: a share, "None (leave out)", "Never captain", or captain at most N.
- These are hard limits, never loosened. If nothing fits, the builder makes fewer lineups and says why. Locked players are exempt (with a note).
- Applies to every way of building (auto, manual, styles, game scripts) and to Your contests tonight: each multi-entry contest's script plan, and the single-entry lineups as one set.
- Results show "Your player limits: ..." under the lineups; tonight's cards show it too.
- Kept for the visit (not saved on the device). Nothing is on by default.

## Files
New: files/ui/src/limits.jsx, files/tests/limits.test.js (6 tests), files/tests/browser_limits_check.js (Playwright, phone width), files/research/exposure/exposure_replay.js + exposure_results.json.
Changed (changes_to_existing_files.patch, 106 changed lines): artifact/dfs.js (limitsFor/limitOf/cptLimitOf/limitsText/zeroLimits; solver noCpt; generate, buildForContests, gppBuild, scriptBuild honor limits), ui/src/dfs.jsx (import, limits in build base and tonight base, LimitsBox, results line), ui/src/tonight.jsx (limits lines).
built_page_index.html = Version 232 + this entry only.

## Tests
- tests/limits.test.js 6/6; tests/dfs.test.js 67/67; tests/lib.test.js 52/52; tests/test_dfs.py 48/48.
- Browser check at 390 px, DAL @ SEA, 10 lineups: set 40%, same captain at most 2, CeeDee Lamb captain at most 1; built 10 of 10; results line shows the limits; no sideways scroll; no page errors.

## Past slates (24 DraftKings Showdowns, 2026 Weeks 12-14, real points)
Best lineup as % of best possible / slates with a lineup at 85%+ / simulated chance of any top 1%:
- 10 lineups, builder only: 82.2% / 10 / 26.3%
- 10, 60% + captain at most 3: 83.4% / 9 / 22.4%
- 10, 40% + captain at most 2: 81.6% / 8 / 16.1% (average lineup 66.8% -> 58.6%)
- 10, 30% + different captain each: 80.5% / 8 / 12.9%
- 20 lineups, builder only: 88.2% / 16 / 41.8%
- 20, 60% + captain at most 5: 87.0% / 13 / 36.6%
- 20, 40% + captain at most 3: 84.5% / 10 / 27.9%
Plainly: limits did not improve results on these slates. Light limits cost little; tight ones cost more. It is a control for how he wants to spread risk, not an edge, and the app's Why text says so. Off by default.

## Merge notes
Apply the patch, copy the new files, build (cd ui && npm run build && python3 build_page.py). No data files. Don't publish data files.
