# Queue entry: late-swap (late swap for all your lineups at once)

Base: live Version 232 (GitHub 0884b44). Independent of line-moves and exposure; all three patches apply together in any order and give identical files (checked: lm+exp+ls, ls+exp+lm, exp+ls+lm).

## What it does
A "Late swap for all your lineups" box on the My lineups page (DFS > My lineups). Classic slates only; hidden on Showdown.
- Lineups come from the DraftKings entries file (My Contests, Edit Entries, Download) read in the app, or from lineups saved in the app for this slate.
- Two ways to swap:
  - "Only fix players who are out" (default): replaces players who are out or have no projection; every other spot stays.
  - "Best projection for every open spot": re-picks every spot whose game has not started.
- Every started player stays. Only players whose game has not started go in. Each slot, the salary left and the team limit are respected.
- No two lineups end up the same. A player swapped into one lineup counts for a little less in the next (spread penalty 0.3), so the set does not pile onto one player.
- Each changed lineup shows who goes out, who comes in, and the change in projection and ceiling.
- Results: "Download the changed entries file" (keeps every entry ID and every unchanged lineup; he uploads it on DraftKings himself), "Download the N new lineups", and for saved lineups "Apply to the saved lineups". Nothing is sent to DraftKings.
- Respects the contest's late swap setting (shows a note and disables the button when off).
- A "What late swap did on past slates" Why block with the numbers below.
- Engine also has a "chase" mode (aim open spots by points so far vs projection). It is NOT offered on screen: it did no better in the replay.

## Files
New: files/ui/src/lateswap.jsx, files/tests/late_swap_set.test.js (5 tests), files/tests/browser_lateswap_check.js (Playwright, phone width; expects fixtures in ./ls/, copies are in files/tests/fixtures/late_swap/), files/research/late_swap/late_swap_replay.js + summarize.py + late_swap_results.json.
Changed (changes_to_existing_files.patch, 71 changed lines):
- artifact/dfs.js: lateSwap gains opts.exclude, opts.valOf, opts.whyOf and a hill climb (climbOpen) that also starts from the current lineup, so re-picking never scores below fixing; new lateSwapSet, chaseMix, netSwap, scoresSoFar; gradeLineup rows carry id. New exports are added after the module.exports line with Object.assign, so the export line is untouched.
- ui/src/dfs.jsx: one import on line 1 and the LateSwapAll box on the My lineups page.
built_page_index.html = Version 232 + this entry only.

## Tests
- tests/late_swap_set.test.js 5/5; tests/dfs.test.js 67/67; tests/lib.test.js 52/52; tests/test_dfs.py 48/48. With line-moves and exposure applied too: also limits 6/6 and line_moves 3/3.
- Browser check at 390 px (DAL@SEA Mon + MIN@NE Thu classic slate, 3 entries from an entries file, uploaded projections): both modes; fix replaces the player listed out; re-pick gives "3 of 3 lineups would change"; no sideways scroll; no page errors. Line-moves and limits browser checks also pass on the combined page.

## Past slates (3 DraftKings Classic slates whose games are all final, real points)
Week 12 Main, Week 12 Sunday-Monday, Week 13 Main. 20 lineups built from the app's pregame projections, 3 seeds each. Swap made one minute before the first afternoon kickoff. "News" = late-game players projected 8+ who had no result (did not play), marked out as they would be known by then.
Change vs no swap (average lineup / best lineup, points):
- Fix players who are out: +1.33 / +0.54 (Week 12 Main had 3 to 8 of 20 lineups with such a player)
- Re-pick open spots for the whole set (shipped mode): +1.83 / -0.06
- Re-pick one lineup at a time, no spread rule: +1.73 / -2.86
- Chase by points so far: +1.69 / -2.35
- Aim at ceiling: +1.86 / -0.06
300 model-drawn versions of each slate: fix best 172.38 vs none 171.55; other arms about equal to fix.
Plainly: fix players who are out every time; re-picking open spots is optional and did not raise the best lineup. Three slates is a small test.
Two more classic slates in the archive (157397, 157399) were left out because they include DAL @ SEA (Dec 7 Monday night), which was not final when this ran. Rerun late_swap_replay.js on them after it is final.

## Merge notes
Apply the patch, copy the new files, build (cd ui && npm run build && python3 build_page.py). No data files. Don't publish data files.
