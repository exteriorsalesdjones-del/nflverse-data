import pandas as pd,re,numpy as np
def nm(s): return re.sub(r'[^a-z]','',str(s).lower().replace(' jr','').replace(' sr','').replace(' iii','').replace(' ii',''))
d=pd.read_csv('miss_rows.csv'); d=d[(d.yr==2026)&(d.avg>=8)]
i=pd.read_parquet('../nfl/hist/injuries_2026.parquet'); i=i[i.game_type=='REG']
rep=set((nm(a)+'|'+t,int(w)) for a,t,w,st in zip(i.full_name,i.team,i.week,i.report_status) if st in('Out','Doubtful','Questionable'))
d=d[np.array([(k,w) not in rep for k,w in zip(d.k,d.w)])&(d.w<=13).values]
for nb,e in [('1',d[d.n==1]),('2+',d[d.n>=2]),('all',d)]:
  a=e.pts.values;u=e.avg.values*0.9
  print(nb,len(e),'played',round(e.play.mean(),2),'MAE keep',round(np.abs(a-u).mean(),2),'zero',round(np.abs(a).mean(),2),'x0.3',round(np.abs(a-0.3*u).mean(),2),'mean actual',round(a.mean(),2),'usual',round(u.mean(),2))
