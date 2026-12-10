# One-off research helper for docs/ADVANCED_DISCOVERY_PLAN.md (2026-12-10). Not app code; run with python3 -I.
import sys,urllib.request,struct,time,gzip,re,json
from concurrent.futures import ThreadPoolExecutor
base=sys.argv[1]; ntiles=int(sys.argv[2]); out=sys.argv[3]
toks=["airup","secrid","bugaboo","littledutch","loopearplug","loopplug","mountainsflame","pinkgellac","merrachi","arteantwerp","dopper"]
size=int(urllib.request.urlopen(base+"checkpoint").read().decode().split("\n")[1])
def path(n):
    g=[]
    while True:
        g.insert(0,n%1000); n//=1000
        if n==0: break
    return "/".join("x%03d"%x for x in g[:-1])+("/" if len(g)>1 else "")+"%03d"%g[-1]
SAN=re.compile(rb"\x82([\x01-\x7f])")
def work(i):
    for a in range(4):
        try:
            d=urllib.request.urlopen(base+"tile/data/"+path(i),timeout=60).read();break
        except Exception as e: time.sleep(2+a*3); d=None
    if d is None: return (0,0,[],None)
    if d[:2]==b"\x1f\x8b": d=gzip.decompress(d)
    p=0;hits=[];n=0;ts0=None
    while p<len(d):
        ts=struct.unpack(">Q",d[p:p+8])[0];et=struct.unpack(">H",d[p+8:p+10])[0];p+=10
        if et==1: p+=32
        l=int.from_bytes(d[p:p+3],"big");body=d[p+3:p+3+l];p+=3+l
        el=struct.unpack(">H",d[p:p+2])[0];p+=2+el
        if et==1:
            l2=int.from_bytes(d[p:p+3],"big");p+=3+l2
        cl=struct.unpack(">H",d[p:p+2])[0];p+=2+cl
        n+=1; ts0=ts
        low=body.lower()
        if any(t.encode() in low.replace(b"-",b"") for t in toks):
            for m in SAN.finditer(body):
                k=m.group(1)[0];s=body[m.end():m.end()+k]
                try: s=s.decode()
                except: continue
                if "." in s and any(t in s.lower().replace("-","") for t in toks): hits.append((ts,s))
    return (n,len(d),hits,ts0)
last=size//256-1; idx=range(last-ntiles+1,last+1)
t0=time.time();N=B=0;H=[];tsmin=9e18;tsmax=0
with ThreadPoolExecutor(16) as ex:
    for n,b,h,ts in ex.map(work,idx):
        N+=n;B+=b;H+=h
        if ts: tsmin=min(tsmin,ts);tsmax=max(tsmax,ts)
json.dump({"entries":N,"bytes":B,"secs":time.time()-t0,"from":tsmin,"to":tsmax,"hits":sorted(set(H))},open(out,"w"),indent=1)
print(N,B,round(time.time()-t0),time.strftime('%Y-%m-%d %H:%M',time.gmtime(tsmin/1000)),time.strftime('%Y-%m-%d %H:%M',time.gmtime(tsmax/1000)),len(set(h for _,h in H)))
