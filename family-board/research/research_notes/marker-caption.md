# Queue entry: "Above fair" caption shows the marker's own record (Dec 13 2026, from the research routine). Ready, not live.

Base: live views.jsx (src/ui/src/views.jsx, sha256 bb17ee29..., same file in live version 1797196111-5463 and on the test copy). Only one file changes; applies with `patch -p1` from src/. Result sha256 74a86869...

## What it does
- Adds markerRecord(S): reads S.grades.betting's "marker" rule (wins, n, avg_implied, avg_model, first week).
- Player sheet > Prices by sportsbook caption: removes "(the book pays clearly more than fair odds)" and adds, when grades are loaded:
  "Since Week 10, marked players scored 24 of 133 times; the price said about 24, the model about 32."
  When grades aren't loaded: "Marked players have scored about as often as the price said, not as often as the model said."
- The rest of the caption ("It's the model's view, not a proven edge ...") and the marker itself are unchanged. No chance, price or model changes.

## Why (research log "Anytime TD Research Log", Dec 13 midday entry)
App's own graded record: live Weeks 10 to 14 Thursday, 24 of 133 marked players scored; the price implied 24.0, the model 32.0. Backtest Weeks 2 to 4: 8 of 36 (price 8.0, model 10.4). Pooled 32 against 32.1 by price and 42.4 by model. "Pays clearly more than fair odds" overstated what the marker has meant.

## Tests
- esbuild parse of views.jsx before and after: OK.
- With twoplus-note and model-only-tag also applied, in both orders: applies cleanly, identical result, parses OK.
- Caption string rendered from live grades.json (graded Dec 13, 4:07 PM ET): as quoted above.
- Not run: full page build and headless browser check (left for the merge session, like other entries).
