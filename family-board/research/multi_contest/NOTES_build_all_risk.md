# Build all by each contest's chip, plus the favorite's lead-back lineup (queue entry 6, Dec 8 2026)

Base: live version 1796702937-422d (which already has queue entries 1 to 4). Independent of entry 5 (twoplus-note, views.jsx only). Asked for by Derek on Dec 8 ("Build it"). Not published anywhere but the test copy.

## What it does

1. **Build all follows each contest's Safer / Balanced / Bold chip** (single-entry contests, `DFS.buildForContests`, `base.byRisk`, on unless `false`). Before, every contest's lineup was picked for prize money back. Now the walk that assigns one lineup per contest adds up a score per contest: Safer = 0.6 x cash rate + 0.4 x prize money back, Bold = 0.6 x top-1% rate + 0.4 x prize money back, Balanced = prize money back, each scaled by the best candidate for that contest (`RISK_MIX`). Each pick's `forContest` now carries `cash`, `risk` and `payoutRead`; the plan card shows "cashed in X%".
2. **Missing payout warning.** The engine adds one warning per contest with no payout table. The Tonight section shows a single alert before Build all naming every single-entry contest with no payout read (`dfs-night-nopay`); the engine's per-contest lines are hidden after the build so they are not shown twice.
3. **The favorite's lead-back lineup** (`base.leadBack`, `leadBackLineup()`): Showdown, two or more single-entry contests. Built on the "favorite controls the game" script (`gppTemplates`, favorite from the game line when there is one, else projections), the favorite's RB1 at captain with that team's kicker and defense locked, then put back on the plain projections. The walk must include it (different captains still hold); if it cannot fit by the second loosening it is left out with a warning. Tonight section: a checkbox, on by default (`dfs-night-leadback`), and the card says "The favorite's lead back at captain".
4. **Emanuel Wilson / missed-games rule.** The rule left Wilson out because he had missed 2+ games and was not on the injury report. Of 61 such player-weeks in the research data only 20% played, so the rule stays. The fix: `checkList` now lists every player the rule left out who usually scores 8+ ("left out: hasn't played since Week X and isn't on the injury report; if he's not on the inactive list, add him back"), so the 90-minute inactive check catches the ones who do play.

## Files

- `changes_to_existing_files.patch` (diff -ru against the live src): artifact/dfs.js, ui/src/tonight.jsx, tests/dfs.test.js (2 new tests).
- New: `files/research/multi_contest/risk_replay.js` (the test below), `risk_sum.js` (adds up its rows), `risk_replay_rows.jsonl` (results), `files/tests/browser_build_all_risk_check.js` (Playwright, paths point at the build workspace; adjust).
- `built_page_index.html`: live 1796702937-422d + this entry.

## Tests (Dec 8)

- Unit: dfs 69 (67 + 2 new), lib 52, limits 6, line moves 3, late swap 5, tracker 5, python 48. All pass.
- Browser at 390 px on DAL @ SEA with the mocked contest screenshot: alert names the five contests without a payout; checkbox on; Build all 15 s; plan shows chips, cash rates and the lead-back card (Charbonnet captain with Myers and the Seahawks, in the $5K Daily Dollar); no sideways scroll, no page errors.
- Replay: all 24 final Showdowns in the archive (Weeks 12-13), the six contests he entered Dec 7 with payout tables filled from his screenshots (2 Bold, 4 Safer), six lineups per slate ($44 a slate, $1,056 in all), scored with real points against an assumed 1,000-lineup field built from projections (an assumption, not the real field):

| Build all | $ back | $ back, any one slate capped at $200 | cashes of 144 | slates paying $44+ | best lineup, % of best possible |
|---|---|---|---|---|---|
| As live (prize money back) | $4,725 | $925 | 30 | 5 | 81.6% |
| By chip | $722 | $722 | 31 | 2 | 80.5% |
| By chip + lead-back | $5,561 | $761 | 33 | 6 | 81.0% |
| As live + lead-back | $5,551 | $751 | 31 | 4 | 80.7% |

  The big totals are one first place each ($4,000 to $5,000 on NO @ CIN, from different lineups depending on the set). Without that one slate nothing here is clearly better: following the chips cashed about as often and returned a little less. The lead-back lineup itself cashed on 6 of 22 slates ($108); a small sample.

## Things to know

- No edge is proven. This makes the plan match the chips he sees; it does not show more money in testing.
- The payout tables for four of the six contests are estimates (only the $25K Bubble Screen and $40K Huddle were read from his screenshots).
- Turning the chip rule off: pass `byRisk: false` in tonight.jsx's buildForContests call (one place).
