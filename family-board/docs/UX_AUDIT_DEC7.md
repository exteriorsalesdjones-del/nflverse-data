# DFS tab: design audit and layout pass (Mon Dec 7 2026)

Status: live. Published as Version 230 on Dec 7 2026, replaced 49 minutes later by Version 231 (built on the older
layout), and live again since Version 232 (the merge of the two; `docs/DFS.md`, last sections). Nothing about how
projections, simulations or lineups are made was changed: this pass only rearranges what the DFS tab already had,
folds the long notes, and remembers settings.
Principle from the brief: simple by default, advanced when needed, actionable by design.

All numbers below were measured in Chromium (Playwright) on the same data (Sunday Dec 6 refresh: Week 13 projections,
the imported DraftKings slates), the Main classic slate, on the last committed page (commit 84a7f98, "before") and on
this pass ("after"). Phone = 390 px, tablet = 820 px, desktop = 1440 px. Not tested on a real phone or with a screen
reader.

## 1. Audit: what was in the way

| Finding | Measured (before, phone) |
|---|---|
| One long page. Builder, player list, saved lineups, check-my-own, the report card and the learning box were all stacked on one screen. | 7,322 px tall after picking a slate (8.7 screens); 19,060 px after a build (22.6 screens) |
| The Build button sat far below the settings. | 6,008 px down the page |
| Every number came with its research note inline (tests, sample sizes, caveats): valuable, but it buried the controls. | 1,724 words before building; 4,887 after |
| No slate picked on opening: two taps to choose Main on every visit. | 2 taps each visit |
| Nothing remembered: lineup count, build mode and switches reset on every visit. | Up to 4 more taps each visit |
| The player list was folded behind a "Review" button in the middle of the build steps, far from the Build button. | Toggle at 1,990 px; Build at 6,008 px |
| The contest step showed nine fields at once, most of them rarely changed. | 9 fields |
| Desktop used a 900 px column on a 1440 px screen. | 4,496 px tall on desktop |
| Smaller items: the slate name was cut off on phones ("…2026-12-…"); the desktop table's sort headers were 20 px tall. | — |

Kept because they work: the honest-estimate wording, a measured number beside every switch, the rules panel, no
sideways scroll, no page errors, the dark theme.

## 2. Workflows, taps from the Home screen (phone)

| Task | Before | After |
|---|---|---|
| Build lineups for the Main slate with the defaults | 4 taps (DFS, slate list, Main, Build) and a scroll of 6,008 px | 2 taps (DFS, Build bar), no scroll |
| Lock a top player, then build | 6 taps (DFS, slate list, Main, Review, Lock, Build), scroll to 6,008 px | 3 taps (DFS, Lock in "Players to know", Build bar), scroll 1,811 px |
| Second visit: same slate, 3 lineups | 6 taps (slate and count not remembered) | 2 taps (DFS, Build bar): both remembered |
| Check lineups you made yourself | 3 taps and a scroll to 6,333 px, then paste | 2 taps (DFS, My lineups), box at 949 px, then paste |
| See last week's report card and past slates | 1 tap and a scroll to 6,607 px | 2 taps (DFS, Results), at the top |

## 3. New structure

The DFS tab now has four pages in a bar under the title (links, so a shared link opens the right page):

- **Build** (#dfs): 1. Slate (picked for you: the one you used last, else the next Main slate), 2. Contest (type and
  field size up front; "Fee, entries and payouts" and "Find a DraftKings contest" fold open), 3. Players to know (six
  short lists: Top projected, Best value, Ceiling, Cheap upside, Games by total with bad weather marked, Hidden value;
  Lock and Out on every row), 4. Build lineups (how to build, how many; everything else under "More settings", which
  opens by itself and says "(N changed)" when something is not at its default), 5. Lineups.
  On screens 1200 px and wider, Slate and Contest sit on the left with Players to know beside them; lineups show two
  per row.
- **Players** (#dfs-players): Hidden value picks and every player, sortable (Projection, Ceiling, Points per $1K,
  Salary, Ownership when a file gives it). A table with sortable headers on wide screens, rows with a Sort menu on
  phones. "My locks and outs" in the Show menu. Tap a name for his full range and usage.
- **My lineups** (#dfs-mine): saved lineups (late swap, entered on the site, scores after the games) and Check my
  own lineups.
- **Results** (#dfs-results): how the projections did, and the record of past slates.

A **Build bar** stays at the bottom of the screen while the page's own Build button is out of sight (always on the
Players page): it shows the slate, the count, locks and outs, and builds from wherever you are. Locks, outs, settings
and built lineups carry between the four pages; the contest folds, More settings, the report card and the past-slates box stay as you left them for the visit.

How the brief's suggested sections map: Dashboard = the app's Home tab (unchanged) plus the top of the Build page;
Player research, Projections and Value picks = Players to know and the Players page; Simulations and Hidden Value
Picks = the Players page; Lineup builder = Build; Game analysis = the Games list (the Lines tab keeps the full game
lines); Performance and backtesting = Results; Settings = remembered on the device plus More settings. A separate
Settings page and a DFS dashboard were not added (section 7).

## 4. Design rules used

- **Result first, evidence one tap away.** Research notes fold behind a small link ("Why?", "Details", "How this was
  tested", "Games and kickoffs"). The text stays in the page, so a screen reader reaches it after the link. 10 folds
  on the Build page.
- **One line per adjustment.** Injuries, bad weather, prop lines, back from missed games: a headline with the count,
  a switch, and Details.
- **Numbered steps**, each a card with a title and one sentence on what it is for.
- **Lists:** name in bold, then position, team and opponent; then salary · the number the list is sorted by (bold) ·
  one more number.
- **One main action** (Build) as a filled button; everything else outlined or text. No new colors: green for actions
  and the selected item, amber and red only for status.
- **Widths:** one column below 1200 px; two from 1200; the DFS tab uses up to 1200 px (other tabs keep 900).
- **Remembered on this device only** (settings, never lineups, locks or names): bad or blocked storage falls back to the
  defaults.

## 5. Measured after (same data and widths)

| | Before | After | Change |
|---|---|---|---|
| Build page height, phone | 7,322 px | 3,120 px | −57% |
| Build page height, tablet | 4,623 px | 2,357 px | −49% |
| Build page height, desktop | 4,496 px | 1,873 px | −58% |
| Build button position, phone | 6,008 px | 2,866 px (and the Build bar from anywhere) | −52% |
| Page after a build, phone | 19,060 px | 11,847 px | −38% |
| Page after a build, desktop | 11,349 px | 5,872 px | −48% |
| First lineup, phone | 7,718 px | 4,066 px (scrolled into view by itself) | −47% |
| Words on the Build page, phone | 1,724 | 582 | −66% |
| Controls on screen, Build page | 55 | 79 | +24: Lock and Out on six players, six list buttons, fold links |
| Machine time from tapping DFS to a ready slate | 0.13 s, then 2 taps | 0.36 s, no taps (the slate's data now loads before the page shows) | |
| Building five lineups, median of 3 alternating runs | 16.6 s (15.3 to 17.5) | 17.5 s (14.9 to 17.6) | no clear difference (ranges overlap) |
| Sideways scroll, page errors | none | none at 320, 390, 820, 1024, 1440 px on all four pages | |

Accessibility checks (after): every control has a name a screen reader can read; no button is under 24 px (the WCAG 2.2
minimum); all checked text meets 4.5:1 contrast (3:1 for large text) in light and dark mode (480 and 482 pieces of
text). 374 of 448 buttons are under 44 px tall (Apple's guideline; most are 36 to 40 px).

## 6. Tests

- Unit tests: `tests/dfs.test.js` 60 and `tests/lib.test.js` 52 pass; Python `test_dfs` 48, `test_bets` 23,
  `test_blend_switch` 13, `test_live_feed` 19, `test_live_tds` 24, `test_odds_feed` 64, `test_grade` passes.
- The ten older browser checks (runs 12 to 18, 147 checks) pass unchanged on the new layout, run through
  `research/experiments/dfs_subpages.js`, which goes to the right DFS page and opens the right fold before each step.
- New: `research/experiments/browser_ux_dec7_check.js`, 39 checks (sub-pages, folds, remembered settings, odd or
  blocked storage, deep links, keyboard, widths, columns, names, tap sizes, contrast). 39 of 39 pass.
- Found by these checks and fixed: the shorter intro had dropped "tested on past seasons' stats, not on real contests"
  (restored word for word); an opened past-slates box closed when you visited another DFS page (now kept for the
  visit); desktop sort headers 20 px tall (now 32); slate names cut off on phones (now wrap, with a readable date).

## 7. Not done, and why

- **"Number of lineups, up to five":** the app keeps up to 20, the owner's earlier choice. Five is the default.
- **Projected ownership against simulated exposure, leverage:** the app has no ownership source; both work only when
  an ownership file is uploaded (as before). Nothing is invented.
- **Significant prop movements:** prop lines are stored, but showing their movement is not built.
- **Exposure targets per player, regenerate one lineup, side-by-side compare, player profile panel, a DFS card on
  Home, a "lineups hit by news" badge on My lineups:** not built in this pass (section 8).
- **Auto refresh:** the data refresh stays the scheduled job; the page does not poll. The header already says when data
  may be out of date.
- **Tablet:** one column at 820 px; two columns start at 1200 px.
- **Opening is 0.23 s slower** (machine time) because the slate is prepared on opening; it replaces two taps.

## 8. Next, in order (ideas, untested; none is claimed as an improvement until it is measured)

1. Lineup cards: a compact view (spots and players only, details folded) and a side-by-side table of the set's
   projection, ceiling, salary left and stack. The page after a build is still 11,847 px on a phone, mostly cards.
2. Rebuild one lineup, keeping the others.
3. Exposure targets per player (at least / at most a share of lineups) beside Lock and Out.
4. "Lineups hit by news" count on the My lineups link, from the existing swap check.
5. A player panel (tap a name anywhere: range, usage, games, flags) instead of the inline detail.
6. A DFS card on Home: slate, start time, data age, saved lineups needing attention.
7. Bigger touch targets (44 px) for the fold links and Lock/Out if phone use shows mis-taps.

## Files

`ui/src/dfs_ux.jsx` (new: folds, remembered settings, slate pick, Players to know, Build bar), `ui/src/dfs.jsx` and
`ui/src/main.jsx` (layout and the four pages), `research/experiments/dfs_subpages.js` and
`research/experiments/browser_ux_dec7_check.js` (checks), `docs/DFS.md` (how to use it).
