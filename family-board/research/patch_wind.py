"""Apply the high-wind cut (Dec 6 2026) to a published page bundle (index.html) without re-running esbuild.
Mirrors artifact/dfs.js (WIND, buildPool) and ui/src/dfs.jsx (U.wCut, WindLine). The minified names differ from
build to build, so they are read from the bundle itself. Every pattern must match exactly once, or the script stops.
Usage: python research/patch_wind.py <in index.html> <out index.html>"""
import re
import sys
from pathlib import Path

src, dst = Path(sys.argv[1]), Path(sys.argv[2])
s = src.read_text()
if "_WIND={mph" in s:
    sys.exit("already patched")


def one(pat):
    m = list(re.finditer(pat, s))
    if len(m) != 1:
        sys.exit(f"expected 1 match, found {len(m)}: {pat[:90]}")
    return m[0]


def sub(old, new):
    global s
    n = s.count(old)
    if n != 1:
        sys.exit(f"expected 1 match, found {n}: {old[:90]}")
    s = s.replace(old, new)


# ---- engine (artifact/dfs.js)
m = one(r'(\w+)\.fullProj=Math\.max\((\w+),0\),\2=\2\*(\w+)\.questionable,\1\.qCut=\3\.questionable,(\w+)\.questionable\+\+,\1\.flags\.unshift\("Questionable this week: counted at "\+Math\.round\(100\*\3\.questionable\)\+"% \("\+(\w+)\(')
E, MEAN, INJ, ST, FMT = m.groups()
SP = one(r'var ' + re.escape(E) + r'=\{id:(\w+)\.id,name:\1\.name').group(1)
A = one(r'if\((\w+)=\w+\.players\[\w+\],' + re.escape(E) + r'\.gsis=').group(1)
OPT = one(r'\w+=!\((\w+)\.injuries&&\1\.injuries\.questionable===!1\),').group(1)
m = one(r'questionable:0,stale:0(?:,back:0)?\},\w+=\{\};Object\.keys\((\w+)&&\1\.players\|\|\{\}\)\.forEach')
PROJ = m.group(1)
sub('var %s={questionable:.7,positions:{RB:1,WR:1,TE:1}}' % INJ, 'var %s={questionable:.7,positions:{RB:1,WR:1,TE:1}},_WIND={mph:15,keep:.85,positions:{QB:1,WR:1,TE:1,K:1}}' % INJ)
q = one(r'\w+=!\(' + re.escape(OPT) + r'\.injuries&&' + re.escape(OPT) + r'\.injuries\.questionable===!1\),').group(0)
sub(q, q + '_wOn=!(%s.weather&&%s.weather.wind===!1),_wG={},' % (OPT, OPT))
st = m.group(0); stn = st.replace('stale:0', 'stale:0,wind:0', 1)
sub(st, stn.replace('Object.keys(', '(%s&&%s.games||[]).forEach(function(_g){var _x=_g&&_g.weather;_x&&_x.wind_mph!=null&&_x.wind_mph>=_WIND.mph&&/^outdoor/.test(String(_g.roof||_x.roof||""))&&(_wG[_g.g]=_x.wind_mph)}),Object.keys(' % (PROJ, PROJ), 1))
anchor = '%s!=null&&isFinite(%s)){%s.proj=Math.max(%s,0);' % (MEAN, MEAN, E, MEAN)
cut = ('{e}.src==="app"&&{m}!=null&&isFinite({m})&&_WIND.positions[{sp}.pos]&&{a}&&{a}.g&&_wG[{a}.g]!==void 0&&({e}.windMph=_wG[{a}.g],_wOn?({e}.preWind=Math.max({m},0),{m}={m}*_WIND.keep,{e}.windCut=_WIND.keep,{st}.wind++,'
       '{e}.flags.unshift("High wind ("+{f}({e}.windMph)+" mph forecast at kickoff): counted at "+Math.round(100*_WIND.keep)+"% ("+{f}({e}.preWind)+" before)")):{e}.flags.unshift("High wind ("+{f}({e}.windMph)+" mph forecast at kickoff): not cut (the switch is off)")),'
       ).format(e=E, m=MEAN, sp=SP, a=A, st=ST, f=FMT)
sub(anchor, cut + anchor)
ret = one(r'injuries:\{week:\w+,slateWeek:[^{}]*,fresh:\w+,cut:' + re.escape(INJ) + r'\.questionable,on:\w+\}\}\}').group(0)
sub(ret, ret[:-2] + ',wind:{mph:_WIND.mph,keep:_WIND.keep,on:_wOn,games:(%s&&%s.games||[]).filter(function(_g){return _wG[_g.g]!==void 0}).map(function(_g){return{g:_g.g,away:_g.away,home:_g.home,mph:_wG[_g.g]}})}}}' % (PROJ, PROJ))
ex = one(r'topSlice:\w+,INJ:' + re.escape(INJ) + ',').group(0)
sub(ex, ex + 'WIND:_WIND,')
# ---- page (ui/src/dfs.jsx)
sub('noDstQb:!1,qCut:!0,', 'noDstQb:!1,qCut:!0,wCut:!0,')
m = one(r'injuries:\{questionable:(\w+)\.qCut\}\}\):null,\[([^\]]*)\]'); U = m.group(1)
sub(m.group(0), 'injuries:{questionable:%s.qCut},weather:{wind:%s.wCut}}):null,[%s,%s.wCut]' % (U, U, m.group(2), U))
f = s.find('"data-testid":"dfs-inj-line"'); fs = s.rfind('function ', 0, f)
INJL = re.match(r'function (\w+)\(\{pool:', s[fs:]).group(1)
body = s[fs:f + 4000]
K = re.search(r'\(0,(\w+)\.jsxs\)\(\w+,\{sx:\{display:"grid"', body).group(1)
BOX = re.search(r'return \w+\.fresh\?\(0,\w+\.jsxs\)\((\w+),\{sx:\{display:"grid"', body).group(1)
TYP = re.search(r'\(0,\w+\.jsxs\)\((\w+),\{variant:"body2",children:\[\(0,\w+\.jsxs\)\("b",\{children:\["Injury report: Week', body).group(1)
FCL, SW = re.search(r'\(0,\w+\.jsx\)\((\w+),\{control:\(0,\w+\.jsx\)\((\w+),\{checked:' + re.escape(U) + r'\.qCut', body).groups()
EST = re.search(r'\(0,\w+\.jsxs\)\((\w+),\{children:\[' + re.escape(U) + r'\.qCut\?', body).group(1)
r = one(r'\(0,' + re.escape(K) + r'\.jsx\)\(' + re.escape(INJL) + r',\{pool:(\w+),re:(\w+)\}\)')
sub(r.group(0), r.group(0) + ',(0,%s.jsx)(WZw,{pool:%s,re:%s})' % (K, r.group(1), r.group(2)))
WL = ('function WZw({pool:e,re:t}){let o=e.wind;if(!o)return null;let r=o.games.filter(i=>e.players.some(l=>l.windMph!=null&&(l.team===i.away||l.team===i.home)));if(!r.length)return null;'
      'let n=e.players.filter(i=>i.windCut).sort((i,l)=>l.preWind-i.preWind),a=n.slice(0,6).map(i=>i.name).join(", ")+(n.length>6?` and ${n.length-6} more`:"");'
      'return(0,K.jsxs)(BOX,{sx:{display:"grid",gap:.5},"data-testid":"dfs-wind-line",children:[(0,K.jsxs)(TYP,{variant:"body2",children:[(0,K.jsx)("b",{children:`High wind: ${r.map(i=>`${i.away} at ${i.home} (${i.mph.toFixed(1)} mph)`).join(", ")}.`})," Forecast wind at kickoff, open-air stadiums only."]}),'
      '(0,K.jsx)(FCL,{control:(0,K.jsx)(SW,{checked:UU.wCut,onChange:i=>{UU.wCut=i.target.checked,UU.result=null,t()},slotProps:{input:{"data-testid":"dfs-wcut"}}}),label:`Count quarterbacks, receivers, tight ends and kickers in these games at ${Math.round(100*o.keep)}%`}),'
      '(0,K.jsxs)(EST,{children:[UU.wCut?`Counted at ${Math.round(100*o.keep)}%: ${a}. `:"","Running backs and defenses are left alone. In 2023\\u20132026 open-air games with 15+ mph wind or rain, quarterbacks scored about 8% and receivers about 10% under the app\'s projections."]})]})}')
for k_, v_ in (("(0,K.", "(0,%s." % K), ("BOX", BOX), ("TYP", TYP), ("FCL", FCL), ("SW,", SW + ","), ("EST", EST), ("UU.", U + ".")):
    WL = WL.replace(k_, v_)
sub('function %s({pool:' % INJL, WL + 'function %s({pool:' % INJL)
dst.write_text(s)
print("patched ->", dst, "names:", dict(E=E, MEAN=MEAN, INJ=INJ, ST=ST, FMT=FMT, SP=SP, A=A, OPT=OPT, PROJ=PROJ, U=U, INJL=INJL, K=K, BOX=BOX, TYP=TYP, FCL=FCL, SW=SW, EST=EST))
