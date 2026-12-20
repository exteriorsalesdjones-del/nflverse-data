# Bet slip: same-game legs priced from a play-by-play game simulation (Dec 20 2026)

Base: live version 1797782977-ef22 (checked Dec 20 about 12 PM ET). The patch changes one file, ui/src/views.jsx (live sha256 c2bef8c8..., result a2640d8e...), and adds new files. Apply with `patch -p1` from src/, then copy files/artifact/* to src/artifact/ and files/tests/game_sim.test.js to src/tests/. It applies cleanly with queue/bankroll (also views.jsx) in either order, checked both ways. No other entry here touches views.jsx's bet slip.

Asked for by Derek on Dec 20 (11:32 AM ET, "I want you to build all of the below", the play-by-play game simulation item). Test copy: "NFL Anytime TD Research (game sim test)", its own artifact so it doesn't overwrite the other test builds running today. Not live.

## What it does

- New artifact/game_sim.js plays a whole game snap by snap, 10,000 times: pass or run from down, distance, field position, score and clock; who gets the ball from each player's usage shares (inside-5 carry and end-zone target shares near the goal line); yards, catches, sacks, scrambles, turnovers, fourth downs, field goals, punts, kickoffs, clock and overtime from league tables fitted on 2023-2025 nflverse play-by-play (artifact/game_sim_params.json, made by research/game_sim/fit_params.py). Each team gets one strength number tuned so its average points match the market's implied team total; each path also draws a day-to-day swing, sized so simulated scores spread around the market lines like 2023-2025 games did (team SD about 9, total SD about 12.9).
- Bet slip: legs grouped by game. For a game with 2+ legs the simulation gives the ratio of "all legs hit" to "legs multiplied". Each leg keeps the app's own chance; the ratio sets how much they move together (kept inside the bounds any joint chance must respect).
- The headline "Chance every leg wins" uses it only for the shapes that beat multiplying in testing: one anytime TD with one game line (total over or under, either team's spread, either team's moneyline), two teammates' anytime TDs with the total, one anytime TD with the scorer's team's spread and the total. A "game simulation" chip marks it, "Multiplied as unrelated" shows the old figure, and an info note says how it was tested. The per-unit return line is hidden then, since a book's same-game price already allows for correlation.
- Everything else (TD pairs, TD triples, spread with total, props, 2+ TDs, opposite-team mixes) keeps plain multiplying and shows "Game simulation, research only: X%" under it.
- Runs in the page after the slip draws (about 0.5 to 1 s per game on a laptop, reused while that game's lines and players stay the same). Players marked out are left out of their team's shares. No data file or refresh change: it reads slate.json's spread, total and candidates' shares.
- Saved slips are unchanged (model_p stays the multiplied chance, no new database field).

## Backtest (held out)

2026 Weeks 1 to 15, 210 finished games. Play tables and the swing size come from 2023-2025 only; usage shares from earlier games only (2026 weeks before the game, 2025 at half weight); TD leg chances are the app's own pregame chances (data/predictions.json); game-line chances are the closing no-margin prices in nflverse's schedule file. Gain is log loss per combo, multiplying minus simulation, x1000; 90% intervals resample whole games.

| combo | combos | hit | multiplied said | sim said | gain | 90% interval |
|---|---|---|---|---|---|---|
| TD + over | 3,167 | 16.6% | 11.8% | 14.8% | +7.7 | +2.8 to +12.6 |
| TD + under | 3,167 | 7.7% | 11.8% | 9.0% | +8.3 | +4.7 to +11.8 |
| TD + own team covers | 3,054 | 14.6% | 11.9% | 14.5% | +3.6 | +1.7 to +5.4 |
| TD + other team covers | 3,054 | 9.7% | 11.9% | 9.2% | +3.5 | +1.2 to +5.6 |
| TD + own team wins | 3,147 | 15.1% | 12.6% | 14.9% | +2.4 | +0.6 to +4.3 |
| TD + own team loses | 3,147 | 9.3% | 11.2% | 8.9% | +2.3 | +0.2 to +4.4 |
| two teammates' TDs + over | 10,808 | 4.3% | 2.8% | 3.8% | +2.9 | +0.9 to +4.8 |
| two teammates' TDs + under | 10,808 | 1.1% | 2.8% | 1.4% | +6.8 | +4.9 to +8.6 |
| TD + own cover + over | 3,054 | 9.4% | 5.9% | 8.7% | +8.6 | +3.8 to +13.1 |
| TD + own cover + under | 3,054 | 5.2% | 5.9% | 5.9% | +0.7 | +0.2 to +1.2 |
| teammates' TDs | 10,808 | 5.4% | 5.5% | 5.1% | +0.0 | -0.6 to +0.6 (not used) |
| opposite teams' TDs | 11,988 | 6.1% | 5.6% | 5.7% | +0.1 | -0.1 to +0.3 (not used) |
| three teammates' TDs | 22,032 | 1.0% | 1.3% | 1.0% | +0.1 | -0.7 to +0.9 (not used) |
| spread + total | 812 | | 25% | 25% | +0.1 | about zero (not used) |

TD + line gains are positive in both halves of the season (Weeks 1-7 and 8-15). The 2026 over hit about 54% of the time, which makes TD + over look stronger than usual; TD + under passing too says the link itself is real. Against the app's 2025 same-team trim, the simulation was a little better on teammates' TDs (+0.8, +0.0 to +1.6), still not better than plain multiplying, so that stays as it is. Full numbers: files/research/game_sim/results_2026_w1_15.json.

What it doesn't show: no tested edge against any sportsbook price, no same-game parlay prices (the app has none), props legs untested. Uses who actually played (an inactive list stand-in) in the backtest.

## Files

- changes_to_existing_files.patch: ui/src/views.jsx only (useGameSim hook, slip summary, notes).
- files/artifact/game_sim.js (6a28a253...), files/artifact/game_sim_params.json (0afa1524...).
- files/tests/game_sim.test.js (8 node tests), files/tests/browser_game_sim_check.mjs (Playwright; HTML, DATA, W, OUT env vars) and its 390 px screenshots.
- files/research/game_sim/: fit_params.py, build_inputs.py, backtest.js, score.py, calib_shock.js, results_2026_w1_15.json. Backtest inputs and rows are in nfl-app/game-sim/.
- built_page_index.html: full rebuild from the live src snapshot with this patch (d2af9ae7...). A rebuild of the unpatched snapshot came out 77 bytes off live's page, so Claude Code should build from src as usual.

## Tests (Dec 20)

- node --test tests/game_sim.test.js: 8 pass (even game about 22.5 points a side and about 62 plays, favourite wins more, QB passing TDs cover receivers' TDs in the same path, scorer goes with the over, bounds, tested shapes, slip groups, out players).
- node --test tests/lib.test.js: 52 pass (unchanged).
- Browser at 390 px with live data, clock set to Dec 20 10 AM ET: Aaron Jones TD + over 45.5 (DET at MIN) shows 25.5% with the game simulation chip and 20.8% multiplied; two DET teammates show the plain 16.2% headline with "Game simulation, research only: 15.6%" and the trim line; two TDs in different games show no simulation text. No page errors, no sideways scroll.
- Not clicked in the claude.ai page itself.
