# Queue entry: "Model only" tag on Week tab rows (Dec 8 2026, from the research routine). Ready, not live.

Base: live views.jsx (src/ui/src/views.jsx, sha256 bb17ee29..., same file in live version 1796737437-4e42 and on the test copy). Only one file changes; applies with `patch -p1` from src/. Applies cleanly together with queue/twoplus-note (checked both orders' result parses).

## What it does
On each Week tab player row, adds an outlined "Model only" chip (with the existing Injury / Windy / role chips) when:
- slate.blend is enabled and covers the player's position (now RB, WR, TE), and
- the game hasn't kicked off, and
- blendFor(c) returns nothing, i.e. no DraftKings/FanDuel price under 2 hours old.
Then the headline "x% to score" is the model's alone. The player sheet already says "model only" under Chance and value; the row didn't. Hover text explains it. No chance, price or model changes.

## Why (research log "Anytime TD Research Log", Dec 3, Dec 4 and Dec 8 entries)
- Weeks 11 to 13 pooled (577 player rows): the price beat the model alone, +9.3 log loss per 1000 (90% range +0.5 to +17.9); the 50/50 blend tied the price.
- Where model and price differ by 10+ points (47 rows), the price was closer on 29.
- Feed pulls are about 1 hour before each kickoff slot (plus Thursday night), so for most of the week every covered row is model-only. Week 13 Sunday: the 4:05/4:25 and Sunday night slots got no pull of their own (odds_feed.json schedule has only the 1 PM slot), so those 5 games were model-only from 2:08 PM ET until kickoff.

## Tests
- esbuild parse of views.jsx before and after (and with twoplus-note applied too): OK.
- Not run: full page build and headless browser check (left for the merge session, like other entries).
