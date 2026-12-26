import json, sys, numpy as np, torch
sys.stdout.reconfigure(encoding='utf-8')
d=json.load(open('ml.json',encoding='utf-8')); X=np.array(d['X'],np.float32); y=np.array(d['y'],np.float32); g=np.array(d['g']); kind=np.array(d['kind'])
rX=np.array(d['rX'],np.float32); rL=np.array(d['rL']); rD=np.array(d['rD']); pos=rL!=''; trap=rD!=''
dev='cuda' if torch.cuda.is_available() else 'cpu'
def fit(mask,seed,cols=None,ep=14):
    torch.manual_seed(seed); XX=X if cols is None else X[:,cols]; RR=rX if cols is None else rX[:,cols]
    mu,sd=XX[mask].mean(0),XX[mask].std(0)+1e-6; Z=np.clip((XX-mu)/sd,-6,6); R=np.clip((RR-mu)/sd,-6,6); n=Z.shape[1]
    net=torch.nn.Sequential(torch.nn.Linear(n,32),torch.nn.ReLU(),torch.nn.Linear(32,16),torch.nn.ReLU(),torch.nn.Linear(16,1)).to(dev); opt=torch.optim.AdamW(net.parameters(),3e-3,weight_decay=1e-3)
    A=torch.tensor(Z[mask],device=dev); B=torch.tensor(y[mask],device=dev)[:,None]
    for e in range(ep):
        for b in torch.randperm(len(A),device=dev).split(2048): opt.zero_grad(); torch.nn.functional.binary_cross_entropy_with_logits(net(A[b]),B[b]).backward(); opt.step()
    with torch.no_grad(): return torch.sigmoid(net(torch.tensor(R,dtype=torch.float32,device=dev)))[:,0].cpu().numpy()
print('10 запусков с разными случайными числами, порог 0.7:')
res=[]
for s in range(10):
    p=fit(g<=240,s); f=p>=.7; res.append(((f&pos).sum(),(f&~pos).sum(),(f&trap).sum()))
print('  верных',[int(a) for a,_,_ in res],'из',pos.sum(),'| ложных',[int(b) for _,b,_ in res],'| из них ловушек',[int(c) for _,_,c in res])
print('Схемы НЕ БЫЛО на тренировке (все города с ней выброшены как примеры этой схемы):')
real={'цепочка':'цепочка','кольцо':'кольцо','ромб':'ромб','сборщик':'сборщик','дробление':'дробление','ночная серия':'ночная серия','телепорт':'телепорт','скачок':'скачок'}
for k in real:
    m=(g<=240)&(kind!=k); r=[]
    for s in range(3):
        p=fit(m,s); f=p>=.7; t=rL==k; r.append((int((f&t).sum()),int((f&~pos).sum())))
    print(f'  без «{k}»: найдено {[a for a,_ in r]} из {(rL==k).sum()}, ложных {[b for _,b in r]}')
