# Refresh runbook

The scheduled refresh runs this in a fresh Claude Code session on this repository
(branch `claude/nfl-nerd-repo-j74hx3`). A person can run the same steps by hand.

Artifact: https://claude.ai/artifact/6vni4HxfKfykT45J3F5SoD

1. `cd family-board && python3 refresh/fetch_sources.py` (needs `refresh/matchup.py`, `refresh/enhance.py`, `refresh/weather.py` and `refresh/wind_study.json` beside `build_data.py`). This also fetches kickoff wind forecasts for the upcoming week (National Weather Service, Open-Meteo for international games; needs api.weather.gov and api.open-meteo.com allowed). A failed forecast is not an error: those games show "No forecast yet".
   Downloads the nflverse files. A failed download keeps the previous good copy.
2. Export uploaded lines for weekly grading (read only):
   `ArtifactData list collection=lines` gives one document per uploader id; for each id,
   `ArtifactData list collection=lines/<id>/weeks out_dir=<tmp>`.
   Then `FB_LINES_DIR=<tmp> python3 refresh/build_data.py`
   (needs `features.py`, `model_v03.py`, `v03_backtest.json`, `referee_index.py`, `grade.py` beside it, and the
   artifact's `data/predictions.json` saved to `artifact/data/predictions.json` first, so pregame chances accumulate).
   If there are no lines yet, run it without `FB_LINES_DIR`.
   Rebuilds `artifact/data/*.json` (including `predictions.json` and `grades.json`; publish both).
   `meta.json` → `health` lists any problem (failed download, model fallback, missing forecasts). Exit code 1 means a final game failed to
   reconcile with the official score: do **not** publish; report the game ids it printed (`unreconciled`). A game that is final on
   the schedule but has no plays in the play-by-play yet is listed under `awaiting_source`: it does not fail the build, its picks stay
   pending, and the next run picks it up. Before building, copy the published `data/meta.json` into the output folder so
   `results_changed_at` only moves when touchdowns, scorers or final scores actually change. `reconciliation.json` also carries
   `scorers_verified` (each scorer's TD count checked against nflverse weekly player stats, which are built from the same play-by-play feed, so this catches a mismatch between the two files but not a scorer the feed itself has wrong; picks settle only when it is true).
   `meta.json` is written last, so a crash leaves the old data and old timestamp in place.
   DFS tab: `build_data.py` also runs `refresh/dfs.py` when that file and `refresh/dfs_model.json` are present
   (this week's projections → `data/dfs.json`; DraftKings slates, salaries and contests → `data/dfs_dk.json`).
   Publish both with the other data files. Either step failing keeps the previous file; missing files skip the step.
   **Before building, also fetch the published `data/dfs_archive.json` into `artifact/data/`** (if it does not
   exist yet, carry on without it). With it on hand the build keeps this week's salaries and pre-kickoff projections
   in it, grades finished games, and writes `data/dfs_results.json`: publish both files with the other data files.
   Without it the build prints "dfs_archive.json was not fetched" and keeps or grades nothing: do not create or
   publish an archive file in that case (the published one stays as it is).
   See docs/DFS.md.
   **Game tags (since Dec 13 2026). Before building, also fetch `src/refresh/race.py.txt`** (Artifact action "read",
   `paths`) **and save it as `family-board/refresh/race.py`**, beside `build_data.py`. `build_data.py` runs it: it
   writes `division` on every game in `games.json` and `slate.json`, and `must_win` (on each game) and `race` in
   `slate.json`; it prints one line, `game tags: {...}`, and from Week 8 on adds about 10 to 30 seconds (it plays out
   the rest of the season 10,000 times for each kickoff time of the week). Nothing else reads these fields. If the
   file was not fetched, or the step has a problem, the build prints "game tags were not worked out", lists it in
   `meta.json` → `health`, and carries on: the page then shows division games and no must-win tag. Publish as usual
   and mention it in the report. See docs/METHOD.md, "Game tags".
2b. Sportsbook feed (FanDuel / DraftKings prices from OddsPapi; `refresh/odds_feed.py`, after `build_data.py`):
   - The API key is entered by the app owner on the Admin page and kept in the owner's private database path. Save it
     straight to a file, **never into the conversation**: `ArtifactData get collection=data/users/me doc_id=oddspapi out_dir=<keydir>`
     (with `out_dir` the result lists the file and does not show its content). Never `cat`, Read or print that file.
     No such document means no key: skip this step (the previous `odds_feed.json` stays as published).
   - Fetch the published `data/odds_feed.json` and, if it exists, `data/odds_feed_history.json` into `artifact/data/`
     first (opening prices for line moves, and last week's prices for grading, come from them).
   - `ODDSPAPI_KEY_FILE=$(find <keydir> -name oddspapi.json) python3 refresh/odds_feed.py pull`, then delete `<keydir>`.
     It prints one line (`odds_feed: {...}`, `odds_feed: skipped ...` or `odds_feed FAILED (previous prices kept): ...`)
     and always exits 0: a failed pull keeps the last prices and records the error for the Admin page. Needs
     api.oddspapi.io reachable. Allow it up to 10 minutes: a failed pull close to kickoff waits 5 minutes and retries once.
   - **Pull schedule (owner's rule): one pull per kickoff slot, about an hour before it.** The script decides, not the
     job: run `pull` on every scheduled run exactly as before, and it contacts the feed only on the hourly run closest
     to one hour before a slot's first kickoff (30-90 minutes before). Kickoffs within 45 minutes of each other share a
     slot, so a normal week is 3 pulls on Sunday, 1 on Monday and 1 on Thursday; other game days get one per slot.
     Every other run prints `odds_feed: skipped ...` and leaves the files unchanged: that is normal, not a failure, and
     needs no notification. Never add `--force` on a scheduled run and never run the script twice to get prices.
   - **Manual refresh requested from the app:** run `python3 refresh/odds_feed.py pull --force` instead (always pulls).
   - A failed scheduled pull is retried once by the script (next hourly run, or inside the same run when the next one
     would be after kickoff). When the printed line ends with `no more attempts, this slot has no fresh prices`,
     notify the owner. A line ending `one retry on the next hourly run` needs no notification yet.
   - Publish `data/odds_feed.json` (and `data/odds_feed_history.json` when present) with the other data files.
   - Odds-only run (hourly job, outside a game window, when a slate game kicks off later the same day in Eastern
     time and a key is saved): fetch only `src/refresh/odds_feed.py.txt`, `data/games.json`, `data/slate.json`,
     `data/odds_feed.json` and `data/odds_feed_history.json`; run the pull; publish only the odds files.
   - The same requests also carry sharp books and exchanges (Pinnacle, Circa, Novig, ProphetX, Kalshi, Polymarket). They are
     used only to work out a fair, no-margin chance for each FanDuel / DraftKings price (`fair` on game lines, `fair_p` on
     touchdown rows) and never shown as prices to bet. A price that beats fair by 1%+ with two references is logged in
     `value_log` inside `odds_feed.json`, followed to kickoff (closing line value) and graded from the final score.
   - ~2 requests plus one per game still to kick off, per pull. Only games that haven't kicked off are requested.
     The slots tried are kept in `odds_feed.json` under `schedule`, so always fetch the published file before running.
2c. Props page and bet slip (`refresh/bets.py`, after the feed step, and also on an odds-only run):
   - Fetch the published `data/bets.json` into `artifact/data/` first (it holds the props archive). If it does not
     exist yet, carry on: the script says the archive starts again from this week. On an odds-only run also fetch
     `data/dfs.json`, `data/bets.json` and `src/refresh/bets.py.txt`.
   - `python3 refresh/bets.py`. It makes no feed requests, prints one line (`bets: ...` or `bets FAILED (previous file
     kept): ...`) and always exits 0. Publish `data/bets.json` with the other data files.
   - It needs the weekly player stats in the cache (`stats_player_week_<season>.parquet`) to settle prop legs; without
     them it keeps the stats already published.
3. `python3 -m pytest -q tests` is not needed; run `node --test tests/lib.test.js`
   only when `artifact/lib.js` changed.
4. Republish the data files to the artifact (same URL), with `files` mapping every
   `data/<name>.json` to `family-board/artifact/data/<name>.json`. Republish
   `artifact/dist/index.html` only if `python3 artifact/build_page.py` was rerun
   after a page change. Omit `capabilities` so the stored rules carry forward.
5. Kickoff snapshots:
   - `ArtifactData list collection=locks` and note the existing ids.
   - `ArtifactData list collection=picks out_dir=<tmp>` and `ArtifactData list collection=parlays out_dir=<tmp>`.
   - `python3 refresh/make_locks.py <tmp> <tmp>/out <existing ids...>` (the snapshot also freezes each member's game
     picks, `game_items` in the same picks documents, as `game_picks`; a game with only game picks gets a snapshot too)
   - For each file printed, `ArtifactData set collection=locks doc_id=<game_id> file_path=<file>`
     (create only; never overwrite an existing lock).
   Game window (hourly job): run when a game kicked off in the last 9 hours or kicks off within the next 3 hours (since Nov 29 2026: injury news
   and inactive lists reach the projections and the DFS tab before lineups lock) **or** the published `meta.json` lists a game
   under "Final but not yet in the play-by-play source" (so a late game is picked up the next hour, not at the next kickoff).
   `health.problems` may also say "No saved pregame chances for <game>": the run started without the published
   `predictions.json`. Fetch it and rebuild before publishing, or that game's pregame record is lost.
6. Report: final games, reconciled games, games awaiting the source, scorer-check mismatches, touchdowns, new snapshots, and any failure.

Never write to `picks`, `parlays`, `lines`, `refs`, `odds`, `overrides` or `reviews` from the refresh. Those belong to members and admins.
