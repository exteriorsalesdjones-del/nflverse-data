# Results scoreboard, one bet slip, game-line chances, player props (Dec 1 2026)

Built on the test copy only. Nothing here places a bet or claims an edge.

1. **Scoreboard** (Pick Hub > Picks > Results): hit rate and return by week for TD picks, game picks and saved slips, at the
   price recorded with each pick (1 unit a pick), for everyone or just me. Baseline column: one unit on every priced TD
   scorer that week (grades.betting, rule "all"). Maths: `FB.scoreboard` (lib.js, tested).
2. **Bet slip** (#slip; #parlays still works): TD, game-line and prop legs. Each leg shows its chance next to its price;
   the slip shows the chance all legs win (`FB.slipChance`, plain multiplication), a labelled same-team TD trim from the
   2025 parlay_corr factors (not the headline: it didn't improve 2026), and the legs' prices multiplied (`FB.slipPayout`,
   not a book's same-game price). Saved to parlays/{uid} as before; legs keep their price; kickoff snapshot freezes
   `leg_id || gsis_id` (make_locks.py, `FB.legId`). Grading: TD legs as before, line legs `FB.gradeGamePick`, prop legs
   `FB.gradePropLeg` from bets.json stats (played with no stat line = 0, didn't play = void). Push and void legs drop out.
3. **Game-line chances** (Lines > Games, open games): each side's no-margin chance from the feed's sharp references at
   the best price's number, with "+ slip". research/line_chances.py (closing prices 2023-26): moneyline chance beats
   the home-team rate by ~82-88 x1e-3 log loss but equals the spread turned into a win chance; spread and total chances
   are no better than 50%. So: fair prices, not edges.
4. **Player props** (Lines > Props, data/bets.json from refresh/bets.py): main line at FD/DK merged (better price per
   side), sharp no-margin chance, the app's projection chance labelled untested, "+ slip". The running check grades the
   archive as games finish. First look (Week 12, 4 games, 195 props): projection worse than the sharp chance
   (-36.5 x1e-3, CI -46.7 to -26.9) and worse than a coin flip; flat bets where it was 5+ points over the price: 99 bets,
   -12.1 units.

Tests: `node --test tests/lib.test.js` (52), `python3 tests/test_bets.py` (23). Runbook step 2c runs bets.py.
