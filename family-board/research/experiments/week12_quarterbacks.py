import json, os, sys
sys.path.insert(0, "refresh"); sys.path.insert(0, "research")
import pandas as pd
from datetime import datetime, timezone
import dfs, starters_noshows as sn
w, tg, inj, ro = sn.load(); qb, d = sn.quarterbacks(w, tg, inj, ro)
names = w.drop_duplicates("pid").set_index("pid").name
q = w[(w.pos == "QB") & (w.attempts.fillna(0) > 0)]
top = q.sort_values("attempts", ascending=False).drop_duplicates(["season", "week", "team"]).set_index(["season", "week", "team"])
m = d[(d.season == 2026) & (d.week >= 10) & ~d.adj_ok]
print("2026 weeks 10-12, teams where the with-reports rule named the wrong quarterback:")
for r in m.itertuples():
    a = top.loc[(r.season, r.week, r.team)]; prevw = tg[(tg.team == r.team) & ((tg.season < r.season) | ((tg.season == r.season) & (tg.week < r.week)))].iloc[-1]; p = top.loc[(prevw.season, prevw.week, r.team)]
    print(f"  wk {r.week} {r.team}: last game {p['name']} ({int(p.attempts)} att, report {r.last_flag}, roster {r.last_roster}) -> played {a['name']} ({int(a.attempts)} att, report {r.actual_flag}, returning {r.actual_returning})")
print("2026 by week, wrong with reports:", {int(k): int((~v.adj_ok).sum()) for k, v in d[d.season == 2026].groupby("week")})
# Week 12: DraftKings' dearest quarterback (file fetched Sun Nov 29 12:37 PM ET) against who threw the most passes
dk = json.load(open(os.environ["S"] + "/arc_chk/dk18.json")); site = dfs.site_starters(dk, now=datetime.fromisoformat(dk["fetched_at"]))
w12 = top.xs((2026, 12), level=(0, 1)); ok = bad = 0; lines = []
for team, nm in sorted(site.items()):
    if team not in w12.index: lines.append(f"{team}: no game row"); continue
    a = w12.loc[team]; good = dfs.norm_name(a["name"]) == nm; ok += good; bad += (not good)
    r = d[(d.season == 2026) & (d.week == 12) & (d.team == team)]
    if not good or (len(r) and not bool(r.iloc[0].adj_ok)): lines.append(f"{team}: DraftKings {nm} | played {a['name']} | DraftKings right {good} | last-game-with-reports right {bool(r.iloc[0].adj_ok) if len(r) else None}")
print("Week 12 teams priced on DraftKings Sunday 12:37 PM ET:", len(site), "| DraftKings dearest quarterback was the main passer:", ok, "| not:", bad); print("\n".join(lines))
r12 = d[(d.season == 2026) & (d.week == 12) & d.team.isin(list(site))]; print("same teams, last-game rule right:", int(r12.last_ok.sum()), "of", len(r12), "| with reports:", int(r12.adj_ok.sum()))
