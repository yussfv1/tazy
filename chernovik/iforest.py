import csv, sys, json, datetime as dt, statistics as st, numpy as np
sys.stdout.reconfigure(encoding='utf-8')
rows=list(csv.DictReader(open(sys.argv[1],encoding='utf-8-sig')))
lab=json.load(open(sys.argv[2],encoding='utf-8')); L,D=lab['L'],lab['D']
S={}
for r in rows: S.setdefault(r['sender_account'],[]).append(float(r['amount']))
X=[]
for r in rows:
    t=dt.datetime.strptime(r['timestamp'],'%Y-%m-%d %H:%M:%S'); a=float(r['amount']); m=st.median(S[r['sender_account']])
    X.append([np.log(a),t.hour,np.log(a/m),np.log1p(int(r['sender_account_age_days'])),['mobile','card','web','atm'].index(r['channel']),len(S[r['sender_account']])])
X=np.array(X,float); rng=np.random.default_rng(7); n=len(X); psi=256
def c(n): return 0 if n<=1 else 2*(np.log(n-1)+0.5772156649)-2*(n-1)/n
def tree(idx,h,H):
    if h>=H or len(idx)<=1: return ('leaf',len(idx))
    f=rng.integers(X.shape[1]); lo,hi=X[idx,f].min(),X[idx,f].max()
    if lo==hi: return ('leaf',len(idx))
    p=rng.uniform(lo,hi); return ('node',f,p,tree(idx[X[idx,f]<p],h+1,H),tree(idx[X[idx,f]>=p],h+1,H))
def path(x,t):
    h=0
    while t[0]=='node': t=t[3] if x[t[1]]<t[2] else t[4]; h+=1
    return h+c(t[1])
T=[tree(rng.choice(n,psi,replace=False),0,8) for _ in range(200)]
s=np.array([2**(-np.mean([path(x,t) for t in T])/c(psi)) for x in X])
for k in (50,100,150):
    top=np.argsort(-s)[:k]; ids=[rows[i]['transaction_id'] for i in top]
    print(f'Isolation Forest, верхние {k}: верных {sum(i in L for i in ids)} из {len(L)}, ловушек {sum(i in D for i in ids)}, прочих ложных {sum(i not in L and i not in D for i in ids)}')
