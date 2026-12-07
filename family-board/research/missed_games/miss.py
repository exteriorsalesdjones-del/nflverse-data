import pandas as pd, numpy as np, re
H='../nfl/hist/'
g=pd.read_csv(H+'games.csv'); g=g[(g.game_type=='REG')&g.home_score.notna()]
def nm(s): return re.sub(r'[^a-z]','',str(s).lower().replace(' jr','').replace(' sr','').replace(' iii','').replace(' ii',''))
rows=[]
for yr in range(2021,2027):
    s=pd.read_parquet(H+f'stats_player_week_{yr}.parquet'); s=s[(s.season_type=='REG')&s.position.isin(['RB','WR','TE'])].copy()
    f=lambda c: s[c].fillna(0) if c in s else 0
    s['pts']=0.1*f('rushing_yards')+6*f('rushing_tds')+f('receptions')+0.1*f('receiving_yards')+6*f('receiving_tds')-f('rushing_fumbles_lost')-f('receiving_fumbles_lost')
    s['k']=s.player_display_name.map(nm)+'|'+s.team
    sn=pd.read_parquet(H+f'snap_counts_{yr}.parquet'); sn=sn[(sn.game_type=='REG')&((sn.offense_snaps>0)|(sn.st_snaps>0))]
    snk=set((nm(a)+'|'+t,w) for a,t,w in zip(sn.player,sn.team,sn.week))
    tw={}
    for x in g[g.season==yr].itertuples(): tw.setdefault(x.home_team,[]).append(x.week); tw.setdefault(x.away_team,[]).append(x.week)
    for t in tw: tw[t]=sorted(tw[t])
    for k,x in s.groupby('k'):
        team=k.split('|')[1]; played={int(w):p for w,p in zip(x.week,x.pts)}
        for w in tw.get(team,[]):
            if (k,w) in snk and w not in played: played[w]=0.0
        weeks=tw.get(team,[])
        for i,w in enumerate(weeks):
            prev=[v for v in weeks[:i] if v in played]
            if len(prev)<2: continue
            last4=[played[v] for v in prev[-4:]]; avg=np.mean(last4)
            last=prev[-1]; nmiss=sum(1 for v in weeks[:i] if v>last)
            if nmiss<1: continue
            rows.append(dict(yr=yr,k=k,pos=x.position.iloc[0],w=w,avg=avg,n=nmiss,play=w in played,pts=played.get(w,0.0)))
d=pd.DataFrame(rows); d.to_csv('miss_rows.csv',index=False)
for lo in [8,0]:
  e=d[d.avg>=lo]; print('avg>=',lo)
  e=e.assign(nb=e.n.clip(upper=4))
  print(e.groupby('nb').agg(N=('play','size'),played=('play','mean'),pts_ratio=('pts',lambda v: v.sum()),avg=('avg','sum')).assign(ratio=lambda t:t.pts_ratio/t.avg).round(3))
