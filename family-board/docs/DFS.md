# DFS lineup tool (DFS tab)

Built Nov 29 2026. Status: working locally and tested; **not pushed or published yet** (waiting for "push and publish").

## How to use it
1. **Slate and salaries.** Pick a DraftKings slate from the list the app imported, or upload the salary file from
   DraftKings ("Export to CSV" on the lineup page) or the player list from FanDuel. The page shows the format, the cap,
   how many players it matched to a projection, the games, and when the salaries and projections were made.
2. **Players and projections.** Open "Review" to see every player's projection, floor, ceiling, usage and status, and
   to lock a player into every lineup or exclude him. Upload a projections file (any CSV with a player column and a
   projection and/or ownership column) to compare it with the app's numbers or to build from it.
3. **Contest.** Pick an imported DraftKings contest or type the details: fee, field size, entries per person, prize
   structure, late swap, how many entries you already have. Uploading your entries file (DraftKings "DKEntries.csv" or
   FanDuel's entries template) counts your existing entries and lets the app fill new lineups into it.
4. **Build.** Choose one to five lineups and the goal: an aggressive / balanced split (five defaults to 3 and 2) or
   **Highest ceilings**, which picks the lineups whose own ceiling (the 85th percentile of the lineup's total on the
   simulated slates, so players who score together count) is highest. Then the value emphasis, the risk, and the
   overlap and exposure limits. The limits still apply to a highest-ceiling set, so it is five different lineups;
   raise "most players two lineups share" to 8 and "most lineups one player is in" to 5 for the literal top five.
5. **Lineups.** Each lineup shows spots, players, games, salaries, salary left, projection, floor, ceiling, its stack,
   why it was built that way, and its value plays with their upside and risk. The set shows cost, exposure, overlap,
   stacks, team spread and the difference between the aggressive and balanced lineups.
6. **Save, export, late swap.** "Save in the app" stores lineups in your private space. "Download upload file" gives
   the file the site's upload page takes; "Fill my entries file" writes lineups into your own entries file. After a
   site confirms an entry, tick "I entered this on the site". "Check swaps for news" proposes replacements for players
   who are out, only in spots whose game has not started; "Re-optimize open spots" improves every open spot.

## What is where
| Piece | File |
|---|---|
| Projections for the week, DraftKings import | `refresh/dfs.py` (run from `build_data.py`), coefficients and test results in `refresh/dfs_model.json` |
| Fitting and testing the projection model | `research/dfs_model.py` → `research/dfs_model_results.json` |
| Lineup engine (rules, file readers, optimizer, simulation, late swap, export) | `artifact/dfs.js` |
| Screen | `ui/src/dfs.jsx`; storage helpers in `ui/src/store.js` |
| Tests | `tests/dfs.test.js` (20), `tests/test_dfs.py` (15); browser run in the session scratchpad (23 checks) |
| Data files the page loads on the DFS tab only | `data/dfs.json` (projections), `data/dfs_dk.json` (DraftKings slates, salaries, contests) |
| Each person's contests and lineups | their private database space `data/users/<id>/dfs` (no rule change needed) |

## How the estimates are made
- **Projection** (model `dfs-usage-v2`). Every stat a fantasy score is made of has its own ridge model per position
  group, built only from a player's earlier games (recent and longer-run usage, shares of the team's targets and
  carries, efficiency), the game line (also multiplied by his own usage: a good game helps a busy player more), the
  share of the ball held by teammates who are out, and what the opposing defense has allowed to his position
  relative to what those players usually score. Touchdowns for runners and receivers use the
  app's existing touchdown model where it rates the player. The page converts the stat line into DraftKings or
  FanDuel points with that site's scoring.
- **Floor and ceiling** are the 15th and 85th percentile of what past players projected in the same range actually
  scored (2023-2025), per position and site.
- **Simulation.** Three separate sets of simulated slates: 600 to build candidate lineups, 1,000 to choose among
  them, 1,500 fresh ones to report on, so no number shown was used to make the choice. Players in one game move
  together the way they did in past seasons (quarterback with his receivers, a defense against the offense it faces).
- **The assumed field** is 150 other lineups built from the same projections, each with its own opinion of every
  player and its own short list, so its most popular player is in about a third of lineups (as in real large
  contests) and not in all of them. It ignores your locks. It is still an assumption: there is no ownership data.
- **Aggressive** lineups are the ones that most often reach the top slice of that field, judged on what each adds to
  the set; **balanced** lineups most often beat its cash line; **highest ceiling** lineups have the best
  85th-percentile total. Tested on fresh slates (docs/DFS_RESEARCH_LOG.md, run 1b), the three differ only a little on
  a multi-game slate and clearly on a single game. The rates rank lineups against each other; they are not real odds.
- **Stack rule (optional, multi-game slates).** Aggressive and highest-ceiling lineups can be required to pair the
  quarterback with one or two of his pass catchers, with or without a player from the other team. Off by default: in
  our simulated tests one teammate changed nothing and two cost projection without a clear gain.
- **Overlap and exposure limits** are kept by building strong lineups for each later spot (defaults: two lineups
  share at most 6 of 9 players and a player is in at most 4 of 5; single game 4 of 6 with no exposure cap).
- **Value play** = cheaper than most at the position AND a real projected role AND a ceiling that is high for the
  price. A low salary alone never qualifies.

## What was tested (projection only, on past seasons)
Walk-forward: each season projected by models fitted on earlier seasons. 2026 (Weeks 1-12) was never used for fitting.

| | 2023-2025 | 2026 |
|---|---|---|
| Player-games | 18,652 | 3,816 |
| Correlation of projection with DraftKings points | 0.636 | 0.640 |
| Typical miss (points) | 4.63 | 4.78 |
| Error removed vs the player's own 10-game average | 7.2% | 5.4% |
| Results above the ceiling (target 15%) | 15.0% | 15.9% |
| Results below the floor (target 15%; a floor of 0 cannot be undershot) | 11.3% | 11.8% |

Kicker estimates are weak (correlation 0.19, then 0.00 in 2026) and are flagged in the app. Defense estimates are
modest (0.31-0.33).
**Not tested:** anything against real DFS contests. No historical salaries, ownership or contest results were available,
so no claim is made that these lineups win or cash.

## Platform rules and where each was checked
| Rule | Source |
|---|---|
| DraftKings Classic: 9 players, $50,000; slots QB, RB, RB, WR, WR, WR, TE, FLEX, DST | DraftKings lobby data and salary file, read Nov 29 2026 |
| DraftKings Showdown: one game, $50,000; captain has his own ID and 1.5x salary; kickers and defenses in the pool | DraftKings lobby data and salary file, Nov 29 2026 |
| Showdown: 1 captain + 5 FLEX, 1.5x points, one player from each team; Classic: players from 2+ games; late swap | DFS guides (ESPN, Fantasy Alarm, Stokastic, RotoGrinders): not in the files |
| FanDuel: $60,000, at most 4 per team, half point per catch, yardage bonuses | FanDuel pages read through web search (FanDuel is blocked from this app's servers) |
| FanDuel single game: MVP 1.5x points and (since 2025) 1.5x salary, five other spots, kickers | FanDuel Research articles via search. The screen lets you correct both settings: this format has changed before |
| FanDuel late swap | Depends on the contest: a per-contest switch, never assumed |
| Entry limits, fee, field size | DraftKings lobby list when imported; otherwise typed in |

FanDuel roster slots are also read from your uploaded template header, and the export writes that same header back.

## Not available, and what the app does instead
- **FanDuel automatic import:** no public feed. Upload the player list.
- **DraftKings payout tables:** DraftKings' `api.` host refuses cloud access. Paste the table or use the assumed shape
  (shown on the screen).
- **Projected ownership and duplication:** no free reliable source. Shown as unavailable unless your uploaded file has
  an ownership column; duplication is never estimated.
- **Routes run:** not published during the season.
- **Entering or editing lineups on a site:** the app never logs in. It produces files and shows manual steps.
  DraftKings' upload page works on a computer, not a phone.
- **Alerts:** in the app only, from the salary file's status column and the app's injury data (hourly at best on game
  days). No push notifications.
- **DraftKings FLEX trick on late swap:** the builder already puts the latest-kickoff eligible player in FLEX; a late
  swap does not move players between spots.

## To make it live (needs the owner's go-ahead)
1. Push the branch and publish the page with `src/refresh/dfs.py.txt`, `src/refresh/dfs_model.json.txt`,
   `src/refresh/build_data.py.txt`, `src/refresh/fetch_sources.py.txt`, `data/dfs.json`, `data/dfs_dk.json`.
2. Add `src/refresh/dfs.py.txt` and `src/refresh/dfs_model.json.txt` to the file list in both scheduled refresh
   tasks. Until then a refresh skips the DFS step quietly and the tab keeps the files published in step 1.
3. Optional: let the hourly odds-only run also execute `python3 refresh/dfs.py dk` and publish `data/dfs_dk.json`, so
   DraftKings statuses refresh hourly before kickoff.
The cloud environment already allows `www.draftkings.com` and `api.draftkings.com` (approved Nov 29).
