import pandas as pd,re,numpy as np
def nm(s): return re.sub(r'[^a-z]','',str(s).lower().replace(' jr','').replace(' sr','').replace(' iii','').replace(' ii',''))
d=pd.read_csv('miss_rows.csv'); d=d[(d.yr==2026)]
i=pd.read_parquet('../nfl/hist/injuries_2026.parquet'); i=i[i.game_type=='REG']
gone=set((nm(a)+'|'+t,int(w)) for a,t,w,st in zip(i.full_name,i.team,i.week,i.report_status) if st in('Out','Doubtful'))
q=set((nm(a)+'|'+t,int(w)) for a,t,w,st in zip(i.full_name,i.team,i.week,i.report_status) if st=='Questionable')
r=pd.read_parquet('../nfl/hist/roster_weekly_2026.parquet'); print(r.status.value_counts().head(8))
act=set((nm(a)+'|'+t,int(w)) for a,t,w,st in zip(r.full_name,r.team,r.week,r.status) if st=='ACT')
inj_wk=i.week.max(); print('inj weeks to',inj_wk)
d=d[d.w<=inj_wk]
d['gone']=[(k,w) in gone for k,w in zip(d.k,d.w)]; d['q']=[(k,w) in q for k,w in zip(d.k,d.w)]; d['act']=[(k,w) in act for k,w in zip(d.k,d.w)]
for lo in [8,0]:
  e=d[(d.avg>=lo)&~d.gone]; e=e.assign(nb=e.n.clip(upper=4))
  print('2026 not Out/Doubtful, avg>=',lo); print(e.groupby('nb').agg(N=('play','size'),played=('play','mean'),pts=('pts','sum'),avg=('avg','sum')).assign(ratio=lambda t:t.pts/t.avg).round(3))
  f=e[e.act&~e.q]; print(' ...also on active roster, not questionable'); print(f.groupby('nb').agg(N=('play','size'),played=('play','mean'),pts=('pts','sum'),avg=('avg','sum')).assign(ratio=lambda t:t.pts/t.avg).round(3))
print('---- by questionable, avg>=0, not gone')
e=d[~d.gone]; e=e.assign(nb=e.n.clip(upper=2))
print(e.groupby(['q','nb']).agg(N=('play','size'),played=('play','mean'),pts=('pts','sum'),avg=('avg','sum')).assign(ratio=lambda t:t.pts/t.avg).round(3))
e=d[~d.gone&(d.avg>=5)]; e=e.assign(nb=e.n.clip(upper=2))
print('avg>=5');print(e.groupby(['q','nb']).agg(N=('play','size'),played=('play','mean'),pts=('pts','sum'),avg=('avg','sum')).assign(ratio=lambda t:t.pts/t.avg).round(3))
