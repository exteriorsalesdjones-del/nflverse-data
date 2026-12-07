import json, collections, numpy as np, sys
R=json.load(open(sys.argv[1]))
R=[r for r in R if not r['out'] and r['pos']!='K']
print('all', len(R), 'hit4', np.mean([r['hit4'] for r in R]).round(3))
for lo,hi,lab in [(0,.02,'<2'),(.02,.05,'2-5'),(.05,.10,'5-10'),(.10,.15,'10-15'),(.15,1.01,'15+')]:
    x=[r for r in R if lo<=r['share']<hi]; print(f"share {lab}: n {len(x)} hit4 {np.mean([r['hit4'] for r in x]):.3f} hit3 {np.mean([r['hit3'] for r in x]):.3f} sim p4 {np.mean([r['p4'] for r in x]):.3f}")
C=[r for r in R if r['share']<.15]
for lab,f in [('role',lambda r:r['role']),('no role',lambda r:not r['role']),('p4>=.05',lambda r:r['p4']>=.05),('p4<.05',lambda r:r['p4']<.05),('p4>=.10',lambda r:r['p4']>=.10)]:
    x=[r for r in C if f(r)]; print(f"  under15 {lab}: n {len(x)} hit4 {np.mean([r['hit4'] for r in x]):.3f}")
# calibration
for lo,hi in [(0,.05),(.05,.1),(.1,.2),(.2,.3),(.3,1)]:
    x=[r for r in R if lo<=r['p4']<hi]; print(f" sim p4 {lo}-{hi}: n {len(x)} real hit4 {np.mean([r['hit4'] for r in x]):.3f}")
def z(v): v=np.array(v,float); s=v.std() or 1; return (v-v.mean())/s
def topk(weights, k=3, minp4=.05, wk=None):
    hits=[];acts=[]
    for sl in sorted(set(r['slate'] for r in C)):
        x=[r for r in C if r['slate']==sl and r['p4']>=minp4 and (wk is None or r['week']==wk)]
        if len(x)<k: continue
        sc=sum(w*z([r[f] for r in x]) for f,w in weights.items())
        idx=np.argsort(-sc)[:k]; hits+= [(x[i]['hit4'],x[i]['hit3']) for i in idx]; acts+=[x[i]['act']/x[i]['sal']*1000 for i in idx]
    return len(hits), np.mean([h[0] for h in hits]).round(3), np.mean([h[1] for h in hits]).round(3), np.mean(acts).round(2)
for name,wts in [('p4',{'p4':1}),('ceilK',{'ceilK':1}),('share',{'share':1}),('p4+ceilK',{'p4':1,'ceilK':1}),('p4+share',{'p4':1,'share':1}),('p3',{'p3':1}),('proj',{'proj':1}),('salary low',{'sal':-1})]:
    print(name, 'all', topk(wts), 'wk12', topk(wts,wk='2026-12'), 'wk13', topk(wts,wk='2026-13'), 'top5', topk(wts,5))
x=[r for r in C if r['p4']>=.05]; print('candidate pool base hit4', len(x), np.mean([r['hit4'] for r in x]).round(3), 'hit3', np.mean([r['hit3'] for r in x]).round(3), 'pts/$1K', np.mean([r['act']/r['sal']*1000 for r in x]).round(2))
for wk in ('2026-12','2026-13'):
    x=[r for r in C if r['p4']>=.05 and r['week']==wk]; print(wk,'base',len(x), np.mean([r['hit4'] for r in x]).round(3), np.mean([r['hit3'] for r in x]).round(3), np.mean([r['act']/r['sal']*1000 for r in x]).round(2))
for name,wts in [('ceilK+share',{'ceilK':1,'share':1}),('ceilK+.5share',{'ceilK':1,'share':.5}),('ceilK+p4+share',{'ceilK':1,'p4':1,'share':1})]:
    print(name, 'all', topk(wts), 'wk12', topk(wts,wk='2026-12'), 'wk13', topk(wts,wk='2026-13'), 'top5', topk(wts,5))
print('minp4 0 ceilK', topk({'ceilK':1},minp4=0), 'minp4 .1', topk({'ceilK':1},minp4=.1))
