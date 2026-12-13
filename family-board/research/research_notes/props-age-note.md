# Queue entry: old-prices note on the Props page (Dec 11 2026, from the research routine). Ready, not live.

Base: live props.jsx (src/ui/src/props.jsx, sha256 cf2bf7e3..., same file in live version 1796996672-696a and on the test copy). Only one file changes; applies with `patch -p1` from src/. Touches no file that entries 5 and 7 change (they patch views.jsx), so it applies with them in any order.

## What it does
At the top of Lines > Props, above "How the chances have done", shows a yellow note when the newest prop prices are over 2 hours old and at least one game is still open:
"These prices are from 22 hours ago. Prop prices are pulled about an hour before each kickoff window, and the pregame ones have been the better guide. Lines often move in between, so a fair chance here may no longer match the book's current line."
The age uses the page's existing ago() helper and the same newest pull time the intro sentence already shows. No chance, price, line or model changes. Same 2-hour rule as the Week tab's "Model only" tag (entry 7).

## Why (research log "Anytime TD Research Log", Dec 11 12:47 PM ET entry)
- Weeks 12 and 13, 446 graded prop rows with a Thursday-night pull and a pregame pull at the same line: the pregame no-margin chance beat the Thursday one, +5.3 log loss per 1000 (90% range +2.6 to +8.0, resampling games). That is about the size of the sharp chance's whole gain over a coin flip on the Props page check (+5.5).
- Another 348 rows (40% of graded rows with two pulls) had a different line by kickoff.
- The page shows the age only at the end of its intro sentence ("Prices as of 2 days ago").
- Right now (Dec 11, 4:50 PM ET) all 729 Week 14 props carry the Thursday 7:09 PM ET pull, so the note would show for the 14 open games until Sunday's first pull.

## Tests
- esbuild parse of props.jsx before and after: OK. Patch applies cleanly to the live file and gives the built file exactly.
- Not run: full page build and headless browser check (left for the merge session, like other entries).
