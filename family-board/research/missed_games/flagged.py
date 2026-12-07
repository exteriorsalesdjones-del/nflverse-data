import pandas as pd,re,json
def nm(s): return re.sub(r'[^a-z]','',str(s).lower().replace(' jr','').replace(' sr','').replace(' iii','').replace(' ii',''))
d=pd.read_csv('miss_rows.csv'); d=d[(d.yr==2026)&(d.avg>=8)]
i=pd.read_parquet('../nfl/hist/injuries_2026.parquet'); i=i[i.game_type=='REG']
rep=set((nm(a)+'|'+t,int(w)) for a,t,w,st in zip(i.full_name,i.team,i.week,i.report_status) if st in('Out','Doubtful','Questionable'))
d=d[[ (k,w) not in rep for k,w in zip(d.k,d.w)]]
out={}
for w in (12,13): e=d[d.w==w]; out[w]=[[k,int(n),bool(p),float(pt)] for k,n,p,pt in zip(e.k,e.n,e.play,e.pts)]; print(w,len(e),e.play.mean(),e[['k','n','play','pts','avg']].to_string())
json.dump(out,open('flagged_1213.json','w'))
