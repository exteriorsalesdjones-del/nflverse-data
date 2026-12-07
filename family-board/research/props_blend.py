"""Does blending sportsbook prop lines into the projection help? (his "Actually 1", Dec 7 2026; feeds artifact/dfs.js PROPS.w)

Week 13: each player's prop-implied stats (latest pre-kickoff line per book, research/props_to_proj.py method) and the
anytime TD price, blended into the app's stat line at w; points with the app's scoring; graded against the archived
projection + the change, vs real DraftKings points. Week 12: the graded rows of research/props_to_proj_results.json
(TD part not separable). Printed: typical miss, RMSE and correlation at w = 0 .. 1, by position.
Result (Dec 7): week 12 miss 5.39 -> 5.23 at w 0.5 (5.14 at 1), RMSE 8.12 -> 7.94, corr .622 -> .641; week 13 miss 4.98
-> 4.98, RMSE 7.12 -> 6.98, corr .570 -> .589; TEs a little worse both weeks. Builder on 22 Showdowns (dfs_replay
style, 20 lineups each): average lineup 68.1% -> 69.2% of the best possible, better in 14 of 22. w = 0.5 chosen.

  python3 research/props_blend.py <dfs_archive.json> <odds_feed_history.json> <odds_feed.json (week 13)> <dfs.json (week 13)> <props_to_proj_results.json>
"""
import json, math, sys, collections
from datetime import datetime, timezone, timedelta
sys.path.insert(0, str(__import__('pathlib').Path(__file__).resolve().parents[1] / 'refresh')); import dfs as D
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]; sys.path.insert(0, str(ROOT / 'research'))
from props_to_proj import devig_over, mean_from_line, prob, COMP  # noqa: E402
import numpy as np
ET = timezone(timedelta(hours=-5))
arc = json.load(open(sys.argv[1]))
hist = json.load(open(sys.argv[2]))
odds = json.load(open(sys.argv[3]))
proj13 = json.load(open(sys.argv[4])); cv = proj13['model']['dist']['yard_cv']
def ko(wk, g):
    s = arc['weeks'][wk]['games'][g]['kickoff_et']; return datetime.fromisoformat(s).replace(tzinfo=ET)
def ts(s): return datetime.fromisoformat(s.replace('Z', '+00:00'))
# ---- week 13 deltas
pl = proj13['players']; by = {}
for pid, v in pl.items(): by.setdefault(D.norm_name(v['n']), []).append(pid)
snap = {}   # latest pre-kickoff snapshot per (pid, stat, line, book)
for r in hist['props']:
    if r['w'] != 13 or r['g'] not in arc['weeks']['2026-13']['games']: continue
    if ts(r['at']) >= ko('2026-13', r['g']): continue
    pid = r.get('id') or (by.get(D.norm_name(r['p'])) or [None])[0]
    if pid not in pl: continue
    k = (pid, r['s'], r['l'], r['b'])
    if k not in snap or snap[k]['at'] < r['at']: snap[k] = r
imp = {}
for (pid, s, l, b), r in snap.items():
    p = r['f'] if r.get('f') is not None else devig_over(r['o'], r['u'])
    if 0.03 < p < 0.97: imp.setdefault(pid, {}).setdefault(s, []).append(mean_from_line(s, l, p))
td = {}
for r in odds['rows']:
    if r['market'] != 'anytime_td' or r.get('gsis_id') not in pl: continue
    g = r['game_id']
    if g not in arc['weeks']['2026-13']['games'] or ts(r['captured_at']) >= ko('2026-13', g): continue
    p = r.get('fair_p') or prob(r['american']) * 0.92
    td.setdefault(r['gsis_id'], []).append(-math.log(1 - min(p, 0.95)))
def blend_c(c, st, lam, wy, wt):
    c = dict(c)
    for s, ms in st.items():
        if s in COMP: c[COMP[s]] = (1 - wy) * (c.get(COMP[s]) or 0) + wy * sum(ms) / len(ms)
    if lam is not None:
        tot = (c.get('rush_td') or 0) + (c.get('rec_td') or 0)
        if tot > 0:
            new = (1 - wt) * tot + wt * lam
            c['rush_td'] = (c.get('rush_td') or 0) * new / tot; c['rec_td'] = (c.get('rec_td') or 0) * new / tot
    return c
W = {}
for wk in ('2026-12', '2026-13'):
    a = arc['weeks'][wk]; P = a['players']; R = a['results']
    rows = []
    if wk == '2026-13':
        for pid in set(imp) | set(td):
            if pid not in P or pid not in R or pid not in pl: continue
            v = pl[pid]; lam = (sum(td[pid]) / len(td[pid])) if pid in td and v['p'] != 'QB' else None
            base = D.mean_points(v['c'], 'dk', cv)
            dy = D.mean_points(blend_c(v['c'], imp.get(pid, {}), None, 1, 0), 'dk', cv) - base
            dt = D.mean_points(blend_c(v['c'], {}, lam, 0, 1), 'dk', cv) - base
            rows.append((pid, P[pid][2], P[pid][4], dy, dt, R[pid][4]))
    else:
        r12 = json.load(open(sys.argv[5]))['rows']
        for r in r12:
            pid = r['pid']
            if pid not in P or pid not in R: continue
            rows.append((pid, P[pid][2], P[pid][4], r['props'] - r['app'], 0.0, R[pid][4]))   # week 12: TD part not separable
    W[wk] = rows
def grade(rows, wy, wt):
    y = np.array([r[5] for r in rows]); x = np.array([r[2] + wy * r[3] + wt * r[4] for r in rows])
    return np.abs(y - x).mean(), np.sqrt(((y - x) ** 2).mean()), np.corrcoef(x, y)[0, 1]
for wk, rows in W.items():
    print(wk, len(rows), 'players; with TD price', sum(1 for r in rows if r[4]))
    for w in (0, .25, .5, .75, 1):
        m, rm, c = grade(rows, w, w if wk == '2026-13' else 0); print(f'  w={w}: miss {m:.2f} rmse {rm:.2f} corr {c:.3f}')
    if wk == '2026-13':
        for wy, wt in ((1, 0), (0, 1), (.5, 0), (.5, .5), (1, .5)):
            m, rm, c = grade(rows, wy, wt); print(f'  yards {wy} td {wt}: miss {m:.2f} rmse {rm:.2f} corr {c:.3f}')
    for pos in ('QB', 'RB', 'WR', 'TE'):
        x = [r for r in rows if r[1] == pos]
        if len(x) >= 5:
            g0 = grade(x, 0, 0); g5 = grade(x, .5, .5 if wk == '2026-13' else 0); g1 = grade(x, 1, 1 if wk == '2026-13' else 0)
            print(f'  {pos} n={len(x)} miss app {g0[0]:.2f} half {g5[0]:.2f} full {g1[0]:.2f}')
json.dump({k: v for k, v in W.items()}, open(Path(__file__).with_name('props_blend_rows.json'), 'w'))
