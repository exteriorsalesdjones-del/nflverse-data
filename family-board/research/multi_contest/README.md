# Several single-entry contests on one slate (Dec 7 2026)

multi_replay.js: the "73% -> 77%" claim. For each of 24 past DK Showdown slates, builds lineups for three single-entry contests (fields 1,960 / 2,745 / 9,512) two ways: each contest alone (autoBuild) vs together (buildForContests, different captains, few shared players). Scores each with real points against the best possible lineup.
"best-of-3 %best" is the 73 -> 77 figure; "avg %best" is 70 -> 67 (the spread costs a little on average).

Run: ROOT=<this src folder> ARC=<dfs_archive.json, the saved past-slate archive> node research/multi_contest/multi_replay.js
