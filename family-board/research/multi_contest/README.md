# Several single-entry contests on one slate (Dec 7 2026)

multi_replay.js: the "73% -> 77%" claim. For each of 24 past DK Showdown slates, builds lineups for three single-entry contests (fields 1,960 / 2,745 / 9,512) two ways: each contest alone (autoBuild) vs together (buildForContests, different captains, few shared players). Scores each with real points against the best possible lineup.
"best-of-3 %best" is the 73 -> 77 figure; "avg %best" is 70 -> 67 (the spread costs a little on average).

Run: ROOT=<this src folder> ARC=<dfs_archive.json, the saved past-slate archive> node research/multi_contest/multi_replay.js

# Build all by each contest's chip, and the favorite's lead back (Dec 8 2026, queue entry build-all-risk)

risk_replay.js: every final Showdown in the archive (24, Weeks 12 and 13), the six contests the owner entered on Dec 7 ($44 a slate), four ways: as it was (prize money back), by chip, by chip + the lead-back lineup, as it was + the lead-back lineup. Real points against an assumed 1,000-lineup field built from projections (an assumption, not the real field). Four of the six payout tables are estimates.
risk_replay_rows.jsonl: the building session's saved rows, one per slate. risk_sum.js adds them up.
The building session's notes, as written: NOTES_build_all_risk.md. No edge is proven: by chip cashed about as often and returned a little less.

Run: ROOT=<this src folder> ARC=<dfs_archive.json> VARS=cur,chip,chiplead,curlead node research/multi_contest/risk_replay.js > rows.log
Add up: node research/multi_contest/risk_sum.js research/multi_contest/risk_replay_rows.jsonl

# A lineup for a close, low-scoring game (Dec 11 2026, queue entry low-score)

low_replay.js: the same replay on 26 final Showdowns (Weeks 12 to 14): by chip + lead back, then with the low-scoring lineup three ways (quarterbacks left out, quarterbacks kept = as built, one defense only).
low_replay_rows.jsonl: the building session's saved rows. low_sum.js adds them up.
The building session's notes, as written: NOTES_low_score.md. Small sample: no edge is proven.

Add up: node research/multi_contest/low_sum.js research/multi_contest/low_replay_rows.jsonl

# Run again at the merge (Dec 13 2026, publishing session)

Both saved row files were added up again and give the tables in the notes. Then the replays were run again with the merged code:
- risk_replay.js on the 24 slates of dfs_archive.json in this folder, all four ways: every row identical to risk_replay_rows.jsonl (96 of 96 slate-variants).
- low_replay.js on its 26 slates, from the live app's data/dfs_archive.json as refreshed Dec 13 at 6:07 PM ET (sha256 ef6c3140..., 35 final Showdowns, the 26 first and in the same order): the baseline (chiplead) and the as-built variant (lowqb) identical to low_replay_rows.jsonl on every slate (52 of 52).
- Its other two variants do not reproduce: `low` and `low1dst` lean on the default for quarterbacks (DFS.LOW.qb), which was flipped to "kept" after the rows were saved. Run today, `low` gives the same rows as `lowqb` (checked on 14 slates).

Three more row files from that day, same contests, same assumptions, the same live archive (`ONLY=i,j` picks the slates by position):
- dec13_as_live_26_rows.jsonl: today's Build all (`cur`, prize money back) on the 26 slates of the low-score replay, so it can be set beside the as-built variant on the same assumed field. `VARS=cur ONLY=0,25 node risk_replay.js`
- dec13_new_slates_risk_rows.jsonl (`cur`, `chip`) and dec13_new_slates_low_rows.jsonl (`chiplead`, `low`, `lowqb`, `low1dst`): the 9 Week 14 Showdowns that finished on Dec 13, which neither entry had seen. `ONLY=26,34`
- dec13_sum.js adds them up.

| Build all | 26 slates of the low-score replay | 9 slates that finished Dec 13 | all 35 |
|---|---|---|---|
| As it is live (prize money back) | $861, 32 of 156 | $504, 17 of 54 | $1,365, 49 of 210 |
| By chip | not run | $488, 17 of 54 | |
| By chip + lead back (entry build-all-risk) | $810, 35 of 156 | $411, 12 of 54 | $1,221, 47 of 210 |
| + low-scoring lineup (both entries, as built) | $1,229, 41 of 156 | $408, 15 of 54 | $1,637, 56 of 210 |

Money back with any one slate capped at $200, then cashes. Fees are $44 a slate. Slate by slate, both entries as built against today's: more money back on 20 slates, less on 14, the same on 1. One slate (WAS @ TEN, Week 13: $1,289 as built, $13 as live) is $187 of the $272 capped difference over the 35. No edge is proven: the entries did better on the slates they were built on and worse on the nine that came after.
