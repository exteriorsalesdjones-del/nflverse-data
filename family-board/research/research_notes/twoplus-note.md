# Queue entry: 2+ TD cost note (Dec 7 2026, from the research routine). Ready, not live.

Base: live views.jsx as published in live version 1796692110-aef5 (src/ui/src/views.jsx, sha256 bb17ee29...). Only one file changes; applies with `patch -p1` from src/.

## What it does
Adds one sentence, "2+ TD prices have paid back far less than anytime prices for the same players this season (Weeks 10 to 13).", in two places:
- Week tab, under the Anytime TD / 2+ TDs toggle, appended to the existing 2+ caption (shown only when 2+ TDs is selected).
- Bet slip, under any 2+ TDs leg (one caption line per such leg).
No numbers, chances or prices change.

## Why (research log "Anytime TD Research Log", Dec 6 and Dec 7 entries)
Same player, same book, flat return per unit at each price:
- Weeks 10 to 13 Thursday (801 rows): 2+ legs paid back far worse than anytime legs; Week 12 unseen: -94% vs -23% under a 35% anytime chance.
- Week 13 Sunday, unseen (332 rows, 12 games): 2+ minus anytime -66.3 points (90% range by resampling games -111.3 to -16.6); under 35% -66.7 (range -124.6 to -6.7). Same at DraftKings and FanDuel.
- A cost finding, not an edge; few double scorers (3 vs about 8.6 implied in Week 13 Sunday).

## Tests
- esbuild parse of views.jsx before and after: both OK.
- Not run: full page build and headless browser check (left for the merge session, like other entries).
