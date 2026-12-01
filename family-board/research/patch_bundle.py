"""Apply this build's UI changes to the published page bundle (index.html) without re-running esbuild.
Mirrors ui/src/store.js blendFor, ui/src/views.jsx (chance line, price-source line) and ui/src/research.jsx (exchange
trial text, recalibration note). Each replacement must match exactly once, or the script stops.
Usage: python research/patch_bundle.py <in index.html> <out index.html>"""
import sys
from pathlib import Path

src, dst = Path(sys.argv[1]), Path(sys.argv[2])
s = src.read_text()
R = [
 # store.js blendFor: market input via the exchanges' no-margin chance (same logic as lib.js blendMarket)
 ('let l=i.map(c=>te.default.americanToProb(c.american)),p=l.reduce((c,u)=>c+u,0)/l.length;return{p:te.default.blendChance(e.p,l,t.model_weight),model:e.p,implied:p,books:i.map(c=>c.book)}}',
  'let l=i.map(c=>te.default.americanToProb(c.american)),p=l.reduce((c,u)=>c+u,0)/l.length,fq=t.market_input==="fair"?i.filter(c=>typeof c.fair_p=="number"&&c.fair_p>0&&c.fair_p<1).sort((c,u)=>(Date.parse(u.captured_at)||0)-(Date.parse(c.captured_at)||0))[0]||null:null;return{p:te.default.blendChance(e.p,fq?[fq.fair_p]:l,t.model_weight),model:e.p,implied:p,input:fq?"fair":"raw",fair:fq?fq.fair_p:null,fair_n:fq?fq.fair_n||1:0,books:i.map(c=>c.book)}}'),
 # views.jsx: chance line
 ('["Chance to score",i?`${Sn(l)} \\xB7 model ${Sn(i.model)} combined with ${[...new Set(i.books)].join(" and ")} (${Sn(i.implied)} implied)`:Sn(l)]',
  '["Chance to score",i?(i.input==="fair"?`${Sn(l)} \\xB7 model ${Sn(i.model)} combined with the exchanges\' fair price (${Sn(i.fair)}, margin removed)`:`${Sn(l)} \\xB7 model ${Sn(i.model)} combined with ${[...new Set(i.books)].join(" and ")} (${Sn(i.implied)} implied)`):Sn(l)]'),
 # views.jsx: price-source line
 ('the chance shown combines the model with those prices when they are under ${te.default.PRICE_FRESH_MIN/60} hours old.`',
  'the chance shown combines the model with those prices when they are under ${te.default.PRICE_FRESH_MIN/60} hours old${o.slate.blend.market_input==="fair"?", using the exchanges\' fair price (margin removed) where the feed has one":""}.`'),
 # research.jsx: exchange trial heading + text
 ('(0,Ne.jsx)("b",{children:"Trial: exchange fair prices as the market input."})',
  '(0,Ne.jsx)("b",{children:e.slate&&e.slate.blend&&e.slate.blend.market_input==="fair"?"In use: exchange fair prices as the market input.":"Trial: exchange fair prices as the market input."})'),
 ("today's blend on the same player-games: ${Bn(s.raw_blend_same_rows_x1000,2)}. It replaces today's blend only if it is clearly better on 300 or more player-games.`",
  "the books' raw prices on the same player-games: ${Bn(s.raw_blend_same_rows_x1000,2)}.${s.vs_raw?` Head to head, exchange minus raw: ${Bn(s.vs_raw.gain_x1000,2)}, likely range ${Bn(s.vs_raw.ci90_x1000[0],2)} to ${Bn(s.vs_raw.ci90_x1000[1],2)}.`:\"\"} ${e.slate&&e.slate.blend&&e.slate.blend.market_input===\"fair\"?\"It passed the rule (300+ player-games, the whole range above zero, no position worse), so the chance shown now uses it; the refresh switches back if a later check stops passing.\":\"It replaces the books' raw prices only when that head-to-head range is above zero on 300 or more player-games with no position worse.\"}`"),
 # research.jsx: recalibration note under the calibration table
 ('rows:n.calibration.map(u=>[u.bin,u.n,bl(u.pred),bl(u.actual),Bn((u.actual-u.pred)*100)+" pts"])}),',
  'rows:n.calibration.map(u=>[u.bin,u.n,bl(u.pred),bl(u.actual),Bn((u.actual-u.pred)*100)+" pts"])}),t.recal_check&&(0,Ne.jsx)(M,{variant:"body2",color:"text.secondary",children:`Recalibration tested ${t.recal_check.tested}: re-fitting the chances on earlier weeks (four ways, ${t.recal_check.live_n} live and ${t.recal_check.backtest_n.toLocaleString()} backtest player-games) did not make them more accurate. Best version ${Bn(t.recal_check.best.gain_x1000,2)} (\\xD71000), likely range ${Bn(t.recal_check.best.ci90_x1000[0],2)} to ${Bn(t.recal_check.best.ci90_x1000[1],2)}, so the gaps above are within normal week-to-week noise and the chances stay as the model gives them.`}),'),
]
for a, b in R:
    n = s.count(a)
    if n != 1:
        sys.exit(f"expected 1 match, found {n}: {a[:80]}")
    s = s.replace(a, b)
dst.write_text(s)
print("patched", len(R), "places ->", dst, len(s), "bytes")
