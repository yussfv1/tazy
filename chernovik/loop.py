import sys, json, numpy as np, torch
sys.stdout.reconfigure(encoding='utf-8'); dev='cuda' if torch.cuda.is_available() else 'cpu'
d=json.load(open('ml.json',encoding='utf-8')); rX=np.array(d['rX'],np.float32); pos=np.array([bool(v) for v in d['rL']]); trap=np.array([bool(v) for v in d['rD']])
G={a:np.loadtxt(f'grid_{a}.csv',delimiter=',',dtype=np.float32) for a in (90000,700000)}
def fit(file,seed):
    A=np.loadtxt(file,delimiter=',',dtype=np.float32); y=A[:,1]; X=A[:,3:]; mu,sd=X.mean(0),X.std(0)+1e-6; n=lambda Q:torch.tensor(np.clip((Q-mu)/sd,-6,6),dtype=torch.float32,device=dev)
    torch.manual_seed(seed); net=torch.nn.Sequential(torch.nn.Linear(24,32),torch.nn.ReLU(),torch.nn.Linear(32,16),torch.nn.ReLU(),torch.nn.Linear(16,1)).to(dev); o=torch.optim.AdamW(net.parameters(),3e-3,weight_decay=1e-3); Z=n(X); Y=torch.tensor(y,device=dev)[:,None]
    for e in range(16):
        for b in torch.randperm(len(Z),device=dev).split(2048): o.zero_grad(); torch.nn.functional.binary_cross_entropy_with_logits(net(Z[b]),Y[b]).backward(); o.step()
    f=lambda Q: torch.sigmoid(net(n(Q)))[:,0].detach().cpu().numpy(); return f,net,mu,sd
def heat(f,g,rule=False):
    p=(g[:,3]>=70) if rule else (f(g[:,4:])>=.7); H=np.zeros((6,8))
    for i in range(6):
        for j in range(8):
            m=(g[:,0]==i)&(g[:,1]==j); k=g[m,2]; q=p[m]; H[i,j]=100*np.mean([q[k==u].sum()>=4 for u in np.unique(k)])
    return H.round().astype(int)
for a in G: print(f'сумма {a}: правила, найдено ≥4 из 5 операций с оценкой ≥70'); print(heat(None,G[a],True))
out={}
for name,file in (('до: лисы быстрые (пауза до 90 мин, комиссия до 12%)','tr_norm.csv'),('после: лисы любые (пауза до 2 дней, комиссия до 28%)','tr_wide.csv')):
    for s in (0,1,2):
        f,net,mu,sd=fit(file,s); q=f(rX)>=.7; print(name,'запуск',s,'| настоящий файл: верных',int((q&pos).sum()),'ложных',int((q&~pos).sum()),'ловушек',int((q&trap).sum()))
    for a in G: H=heat(f,G[a]); out[name[:2]+str(a)]=H.tolist(); print('  сумма',a); print(H)
    torch.save({'sd':net.state_dict(),'mu':mu,'s':sd},'net_'+file[3:7]+'.pt')
json.dump(out,open('heat_ml.json','w'))
