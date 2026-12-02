# Experiment scripts and their output (research log, runs 5 and 9)

These ran against a trial copy of `artifact/dfs.js` with one addition: an optional cap on the correlation of two
lineups' simulated scores (`settings.maxCorr`). The trial copy and the data files they read lived in the session
scratchpad (`S` in the scripts), so the scripts are kept here as a record of exactly what was run, with their output.
Nothing in the app uses them.

Run 9 (Dec 2): `small_sets.js` (sets of 2 to 5 lineups under the three settings; logs `small_sets_week13_main.log`,
`small_sets_week13_thumon.log`, and `small_sets_week12_real.log` with real points), `which_limit.js` (which default
limit binds at five lineups; `which_limit.log`) and `single_entry.js` (one lineup: tournament pick against highest
projection; `single_entry_week13.log`, `single_entry_week12.log`). They used a trial copy made the same way from the
Dec 2 `artifact/dfs.js` (`dfs_corr2.js`).

Run 10 (Dec 2): `week12_quarterbacks.py` (recent quarterback misses by name, and DraftKings' dearest quarterback
against the main passer in Week 12) and `week12_no_shows.py` (every Week 12 player projected for 5+ points who recorded
nothing, with what each free source said beforehand). Both read files from the session scratchpad (`S`); the history
test itself is `research/starters_noshows.py`.
