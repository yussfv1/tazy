import json, sys, time, numpy as np, torch
sys.stdout.reconfigure(encoding='utf-8'); torch.manual_seed(7); np.random.seed(7)
d=json.load(open('ml.json',encoding='utf-8')); X=np.array(d['X'],np.float32); y=np.array(d['y'],np.float32); g=np.array(d['g']); kind=np.array(d['kind'])
rX=np.array(d['rX'],np.float32); rL=d['rL']; rD=d['rD']; rid=d['rid']
mu,sd=X.mean(0),X.std(0)+1e-6; Z=(X-mu)/sd; rZ=np.clip((rX-mu)/sd,-6,6); Z=np.clip(Z,-6,6)
tr=g<=240; va=g>240; dev='cuda' if torch.cuda.is_available() else 'cpu'
def evalreal(p,name,thr=.7):
    f=p>=thr; pos=np.array([bool(v) for v in rL]); trap=np.array([bool(v) for v in rD])
    print(f'  НАСТОЯЩИЙ ФАЙЛ {name}: тревог {f.sum()}, верных {(f&pos).sum()}/{pos.sum()}, ложных {(f&~pos).sum()} (ловушек {(f&trap).sum()} из {trap.sum()})')
    miss={}; 
    for a,b in zip(rL,f):
        if a and not b: miss[a]=miss.get(a,0)+1
    print('     пропущено',miss,'| ложные',[rid[i] for i in np.where(f&~pos)[0]][:12])
for name,layers in (('логистическая регрессия',[]),('нейросеть 24-32-16-1',[32,16])):
    mods=[];n=Z.shape[1]
    for w in layers: mods+=[torch.nn.Linear(n,w),torch.nn.ReLU()]; n=w
    net=torch.nn.Sequential(*mods,torch.nn.Linear(n,1)).to(dev); opt=torch.optim.AdamW(net.parameters(),3e-3,weight_decay=1e-3)
    A=torch.tensor(Z[tr],device=dev); B=torch.tensor(y[tr],device=dev)[:,None]; t=time.time()
    for ep in range(14):
        for b in torch.randperm(len(A),device=dev).split(2048):
            opt.zero_grad(); torch.nn.functional.binary_cross_entropy_with_logits(net(A[b]),B[b]).backward(); opt.step()
    with torch.no_grad():
        p=torch.sigmoid(net(torch.tensor(Z[va],device=dev)))[:,0].cpu().numpy(); r=torch.sigmoid(net(torch.tensor(rZ,dtype=torch.float32,device=dev)))[:,0].cpu().numpy()
    yy=y[va]>0; f=p>=.7; print(f'{name}: обучение {time.time()-t:.0f} с, параметров {sum(q.numel() for q in net.parameters())}; на 60 новых городах найдено {100*(f&yy).sum()/yy.sum():.1f}%, точность {100*(f&yy).sum()/f.sum():.1f}%')
    for th in (.5,.7,.9): evalreal(r,f'порог {th}',th)
    np.save('p_'+str(len(layers))+'.npy',r)
# сравнение: насколько отличаются признаки настоящего файла от выдуманных городов
print('средние признаков настоящий/выдуманный:',{n:(round(float(a),2),round(float(b),2)) for n,a,b in zip(d['NAMES'],rX.mean(0),X.mean(0))})
