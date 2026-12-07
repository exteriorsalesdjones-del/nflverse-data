import pandas as pd,re
def nm(s): return re.sub(r'[^a-z]','',str(s).lower().replace(' jr','').replace(' sr','').replace(' iii','').replace(' ii',''))
d=pd.read_csv('miss_rows.csv'); d=d[(d.yr==2026)&(d.avg>=8)]
i=pd.read_parquet('../nfl/hist/injuries_2026.parquet'); i=i[i.game_type=='REG']
rep=set((nm(a)+'|'+t,int(w)) for a,t,w,st in zip(i.full_name,i.team,i.week,i.report_status) if st in('Out','Doubtful','Questionable'))
d=d[d.w<=i.week.max()]; d['rep']=[(k,w) in rep for k,w in zip(d.k,d.w)]
e=d[~d.rep]; print('not on report:',len(e),'played',round(e.play.mean(),3))
for nb,g in e.groupby(e.n.clip(upper=3)): print(' missed',nb,'N',len(g),'played',round(g.play.mean(),3),'pts',round(g.pts.mean(),1),'usual',round(g.avg.mean(),1))
for lo in [8,12,15]:
  g=e[(e.n==1)&(e.avg>=lo)]; print(' missed 1, avg>=',lo,'N',len(g),'played',round(g.play.mean(),3))
print(e[e.n==1].sort_values('avg',ascending=False)[['k','w','avg','play','pts']].head(25).to_string())
print('--- error per player (usual vs 0)')
for nm_,g in [('missed1',e[e.n==1]),('missed2+',e[e.n>=2]),('all',e)]:
  print(nm_,len(g),'keep',round((g.pts-g.avg).abs().mean(),2),'zero',round(g.pts.abs().mean(),2))
