import torch, json, numpy as np, sys
sys.stdout.reconfigure(encoding='utf-8'); import torch.serialization as ts
o={}
for k,f in (('before','net_norm.pt'),('after','net_wide.pt')):
    z=torch.load(f,map_location='cpu',weights_only=False); s=z['sd']; o[k]={'mu':[round(float(v),4) for v in z['mu']],'sd':[round(float(v),4) for v in z['s']],'L':[[[round(float(v),3) for v in r] for r in s[f'{i}.weight'].tolist()]+[[round(float(v),3) for v in s[f'{i}.bias'].tolist()]] for i in (0,2,4)]}
json.dump(o,open('nets.json','w'),separators=(',',':')); print('nets.json',len(json.dumps(o,separators=(',',':'))))
