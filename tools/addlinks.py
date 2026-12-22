import json,math,sys
p=sys.argv[1]; R=float(sys.argv[2]) if len(sys.argv)>2 else 150
s=open(p).read(); d=json.loads(s[s.index('=')+1:].rstrip(';'))
C=d['c']
def hav(a,b):
    r=6371000;la1,lo1,la2,lo2=map(math.radians,(a[0],a[1],b[0],b[1]))
    h=math.sin((la2-la1)/2)**2+math.cos(la1)*math.cos(la2)*math.sin((lo2-lo1)/2)**2;return 2*r*math.asin(math.sqrt(h))
have={(min(a,b),max(a,b)) for a,b,_ in d['links']}
ways=[('r',r['v']) for r in d['runs']]+[('l',[l['v'][i] for i in l['s']]) for l in d['lifts']]
added=0
for l in d['lifts']:
    for s_ in (l['s'][0],l['s'][-1]):
        v=l['v'][s_]; own=set(l['v'])
        for kind,vs in ways:
            if set(vs)&own: continue
            best=min(((hav(C[v],C[u]),u) for u in vs),default=None)
            if best and 45<=best[0]<=R:
                k=(min(v,best[1]),max(v,best[1]))
                if k not in have: have.add(k); d['links'].append([k[0],k[1],round(best[0])]); added+=1
open(p,'w').write("window.SKIDATA="+json.dumps(d,separators=(",",":"),ensure_ascii=False)+";")
print("added",added)
