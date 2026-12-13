# Build all: always include one lineup for a close, low-scoring game (queue entry 7, Dec 11 2026)

Base: live version 1796996672-696a + queue entry 6 (build-all-risk). Apply entry 6 first; this patch is against the live src with entry 6 applied. Asked for by Derek on Dec 11 ("Add low-scoring lineup"), the day after MIN @ NE was a low-scoring game. Published only to the test copy.

## What it does

- New `DFS.lowScoreLineup()` (artifact/dfs.js, settings in `DFS.LOW`): uses the "low" game script from `gppTemplates` (both kickers and both defenses as captain choices), locks both defenses, tries each kicker/defense at captain, keeps the best, then puts it back on the plain projections. QBs stay in play (`LOW.qb: false`), because keeping them did better in the replay below.
- `buildForContests` with `base.lowScore`: Showdown, 3 or more single-entry contests. The low-scoring lineup is added to the candidates and the walk must include it, along with the lead-back lineup from entry 6, with every captain still different. If it can't fit by the second loosening it is dropped first (before the lead back) with the warning "The low-scoring lineup did not fit with different captains in each contest, so it was left out." The pick carries `lowScore: true`.
- Tonight section (ui/src/tonight.jsx): a checkbox, on by default, shown with 3+ single-entry contests: "Always include one lineup for a close, low-scoring game: a kicker or defense at captain, with both defenses" (`dfs-night-lowscore`). The plan card shows "Built for a close, low-scoring game (a defense/kicker at captain, both defenses)" (`dfs-night-lowscore-tag`).

## Files

- `changes_to_existing_files.patch` (git diff against live + entry 6): artifact/dfs.js, ui/src/tonight.jsx, tests/dfs.test.js (1 new test).
- New: `files/research/multi_contest/low_replay.js` (the replay, adapted from entry 6's risk_replay.js), `low_sum.js`, `low_replay_rows.jsonl` (one row per slate and variant), `files/tests/browser_lowscore_check.js` (Playwright; paths point at the build workspace, adjust).
- `built_page_index.html`: live 1796996672-696a + entry 6 + this entry (sha256 989f9f94...).

## Tests (Dec 11)

- Unit: dfs.test.js 68 pass, 2 fail. The 2 failures ("game scripts: the lifts are the measured ones..." and "learning: the rule proposes only on 5 of the last 6 weeks...") also fail on the unpatched live src, so they come from the live data, not this change. The new test checks: the low lineup is picked with a K or DST captain and both defenses, the lead back is still there, all captains differ, not forced with 2 contests, off unless asked.
- Browser at 390 px on MIN @ NE (Dec 10) with 3 single-entry contests: both boxes shown and checked; Build all 1.3 s; low tag on a Vikings DST captain lineup with the Patriots DST, lead-back tag on A. Jones captain; unchecking removes the low lineup; with 2 contests the box is hidden; no sideways scroll, no page errors.
- Replay: 26 final DK Showdowns (Weeks 12-14), the six contests he entered Dec 7 ($44 a slate), scored with real points against an assumed 1,000-lineup field built from projections (an assumption, not the real field):

| Build all | $ back, any slate capped at $200 | cashes of 156 | best lineup, % of best possible | low lineup cashed |
|---|---|---|---|---|
| Entry 6 (chip + lead back) | $810 | 35 | 81.0% | - |
| + low lineup, QBs left out | $948 | 37 | 81.3% | 5 of 26 |
| + low lineup, QBs kept (built) | $1,229 | 41 | 83.1% | 4 of 26 |
| + low lineup, one defense only | $1,188 | 44 | 83.1% | 4 of 26 |

  Uncapped totals are driven by single first-place-sized wins (NO @ CIN $5,000; WAS @ TEN $1,289 for the built version). Small sample: no edge is proven.

## Things to know

- Turning it off: `lowScore: false` in tonight.jsx's buildForContests call, or the user unchecks the box.
- Payout tables for four of the six replay contests are estimates, as in entry 6.
