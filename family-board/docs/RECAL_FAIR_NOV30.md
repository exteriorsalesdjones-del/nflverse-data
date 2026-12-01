# Nov 30 2026: recalibration, exchange prices in the blend, data-source labels

Built on a test copy. Nothing here reaches the live app until the owner says so.

## 1. Recalibration of the chances: tested, not adopted
`research/recalibration.py` (results in `research/recalibration_results.json`). Four ways of re-fitting the model's
chances on the log-odds scale, each week fitted only on earlier weeks:

| Version | Scored on | Player-games | Gain x1000 | 90% range | Positions worse |
|---|---|---|---|---|---|
| One fit on all earlier weeks | live weeks 10-12 | 616 | +0.13 | -0.39 to +0.64 | QB, WR |
| Fit on earlier live weeks only | live weeks 11-12 | 418 | -0.75 | -3.09 to +1.47 | QB, TE |
| Shift only, earlier live weeks | live weeks 11-12 | 418 | -0.48 | -2.22 to +1.26 | QB, RB, TE |
| One fit per position | live weeks 10-12 | 616 | +0.09 | -1.25 to +1.38 | QB, TE, WR |
| One fit on all earlier weeks | backtest weeks 2-9 | 2,879 | -1.58 | -2.46 to -0.68 | all |

None passes the rule (whole range above zero, no position worse). Today's fit on everything is intercept 0.003,
slope 1.022: almost exactly "no change". The live 20-30% band (forecast 24.6%, scored 18.2% on 170 player-games) is
about two standard errors and not monotone with the bands around it, so a smooth re-fit cannot fix it without hurting the
rest. The chances stay as the model gives them; grade.py `RECAL_CHECK` keeps the result for the Research tab.

## 2. Exchange prices in the blend: passes, switched on automatically
`research/fair_blend.py` (results in `research/fair_blend_results.json`). Same 324 live player-games (RB/WR/TE, weeks
11-12, 28 games) with both a books' price and the exchanges' no-margin chance before kickoff:

| Chance | Log loss |
|---|---|
| Model alone | 0.4671 |
| Blend with books' raw price (today) | 0.4604 |
| Blend with exchanges' no-margin chance | 0.4570 |

Exchange blend minus today's blend: +3.31 x1000, 90% range +0.01 to +6.63 (game resampling, refresh seed; 40 other
seeds all kept the low end above zero, lowest +0.01), better at every position (RB +2.4, TE +5.4, WR +2.8) and in both
weeks. It passes the rule, narrowly: only two weeks of exchange prices exist.

How it runs:
- `grade.py` adds `blend_fair_live.vs_raw` (paired check with its 90% range) every grading run.
- `build_data.blend_setting()` sets `slate.blend.market_input` to `"fair"` while `vs_raw` passes `BLEND["fair_switch"]`
  (300+ player-games, range above zero, no position worse) and back to `"raw"` if a later week stops passing.
  The auto-off check then follows the input in use (`blend_fair_live` vs the model).
- `lib.js blendMarket()` / `store.js blendFor()`: with `"fair"`, the market side is the newest exchange chance on the
  feed rows in use; a player with no exchange chance keeps the books' raw implied chance.
- Value flags, the "Above fair" marker and the flat-bet record are unchanged (they compare prices with the model's own
  chance).

## 3. Data-source labels
`meta.json not_connected` and `slate.json missing` said sportsbook prices weren't connected (an old PropLine note).
`build_data.price_feed_status()` now reads `odds_feed.json`: a working feed is listed under sources
("OddsPapi sportsbook feed (DraftKings/FanDuel)"); a failing or missing feed says so instead.

## Tests
`node --test tests/lib.test.js tests/dfs.test.js` (74 pass), `python tests/test_odds_feed.py` (64 pass),
`python tests/test_dfs.py` (34 pass), new `python tests/test_blend_switch.py` (13 pass).

## Page build
The test page is the live bundle with the same UI changes applied by `research/patch_bundle.py` (each replacement
must match exactly once). A clean rebuild (`cd ui && npm ci && npm run build && python3 build_page.py`) needs the UI's
packages installed.
