import pandas as pd, numpy as np, sys
H=sys.argv[1]
g=pd.read_csv(H+'/games.csv'); g=g[(g.game_type=='REG')&g.season.between(2021,2026)&g.result.notna()&g.total_line.notna()]
g=g[(g.weekday=='Sunday')&(g.gametime<'19:00')]   # Sunday afternoon games: the main slate
w=pd.concat([pd.read_parquet(f'{H}/stats_player_week_{y}.parquet') for y in range(2021,2027)]); w=w[w.season_type=='REG']
n=lambda c: pd.to_numeric(w[c],errors='coerce').fillna(0)
w['dk']=n('passing_yards')*.04+n('passing_tds')*4-n('passing_interceptions')+n('rushing_yards')*.1+n('rushing_tds')*6+n('receptions')+n('receiving_yards')*.1+n('receiving_tds')*6 \
  +3*(n('passing_yards')>=300)+3*(n('rushing_yards')>=100)+3*(n('receiving_yards')>=100)
w['tgt']=n('targets'); w['att']=n('attempts')
w=w.sort_values(['player_id','season','week']); w['ewt']=w.groupby('player_id').tgt.transform(lambda x:x.shift(1).ewm(halflife=4,min_periods=1).mean())
rows=[]
for (s,wk),gg in g.groupby(['season','week']):
    if len(gg)<6: continue
    tops=set(gg.sort_values('total_line',ascending=False).game_id.head(3))
    ww=w[(w.season==s)&(w.week==wk)]
    for _,r in gg.iterrows():
        for team in (r.home_team,r.away_team):
            t=ww[ww.team==team]; q=t[t.position=='QB'].sort_values('att',ascending=False).head(1)
            if not len(q): continue
            pc=t[t.position.isin(['WR','TE'])&t.ewt.notna()].sort_values('ewt',ascending=False).head(2)
            rows.append(dict(season=s,week=wk,game=r.game_id,top3=r.game_id in tops,total=r.total_line,n=len(gg),qb=float(q.dk.iloc[0]),stack2=float(q.dk.iloc[0]+pc.dk.sum()),stack1=float(q.dk.iloc[0]+pc.dk.head(1).sum())))
d=pd.DataFrame(rows)
print('weeks',d.groupby(['season','week']).ngroups,'team-stacks',len(d),'avg games per slate',round(d.groupby(['season','week']).n.first().mean(),1))
for col in ['stack2','stack1','qb']:
    best=d.loc[d.groupby(['season','week'])[col].idxmax()]
    share=d.groupby(['season','week']).apply(lambda x:x.top3.mean()).mean()
    top5=d.groupby(['season','week']).apply(lambda x:x.nlargest(5,col).top3.mean()).mean()
    print(col,'best came from a top-3 game %.0f%% of weeks; top-5 stacks %.0f%% from top-3 games; top-3 games are %.0f%% of stacks; avg pts top3 %.1f others %.1f' % (100*best.top3.mean(),100*top5,100*share,d[d.top3][col].mean(),d[~d.top3][col].mean()))
# per season
best=d.loc[d.groupby(['season','week']).stack2.idxmax()]; print(best.groupby('season').top3.agg(['mean','count']).round(2).to_dict())
