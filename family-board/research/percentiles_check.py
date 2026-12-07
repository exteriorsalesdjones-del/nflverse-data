import json,sys,numpy as np
d=json.load(open(sys.argv[1]));P=d['probs'];R=d['rows']
def cov(rows):
    out=[]
    for j,p in enumerate(P):
        v=[ (1.0 if r['act']<r['curve'][j]-1e-9 else 0.5 if abs(r['act']-r['curve'][j])<1e-9 else 0.0) for r in rows]
        out.append(round(float(np.mean(v)),3))
    return out
print('probs   ',P)
for lab,f in [('all',lambda r:True),('wk12',lambda r:r['wk']=='2026-12'),('wk13',lambda r:r['wk']=='2026-13')]+[(p,(lambda q:lambda r:r['pos']==q)(p)) for p in ['QB','RB','WR','TE','DST','K']]:
    x=[r for r in R if f(r)]; print(f"{lab:5s} n{len(x):4d}",cov(x))
# interval coverage 25-75, 10-90, 5-95
for lab,a,b in [('25-75',4,8),('15-85',3,9),('10-90',2,10),('5-95',1,11)]:
    for wk in ['2026-12','2026-13']:
        x=[r for r in R if r['wk']==wk]; print(lab,wk, round(np.mean([r['curve'][a]<=r['act']<=r['curve'][b] for r in x]),3))
# median vs mean as point estimate
for wk in ['2026-12','2026-13']:
    x=[r for r in R if r['wk']==wk]; a=np.array([r['act'] for r in x]); pr=np.array([r['proj'] for r in x]); md=np.array([r['curve'][6] for r in x])
    print(wk,'MAE mean',np.abs(a-pr).mean().round(2),'MAE median',np.abs(a-md).mean().round(2))
# pinball loss vs a naive fixed-width curve? skip
