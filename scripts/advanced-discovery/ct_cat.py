# One-off research helper for docs/ADVANCED_DISCOVERY_PLAN.md (2026-12-10). Not app code; run with python3 -I.
import sys,urllib.request,struct,gzip,re,collections
from concurrent.futures import ThreadPoolExecutor
base=sys.argv[1]; ntiles=int(sys.argv[2]); offset=int(sys.argv[3])
size=int(urllib.request.urlopen(base+"checkpoint").read().decode().split("\n")[1])
def path(n):
    g=[]
    while True:
        g.insert(0,n%1000); n//=1000
        if n==0: break
    return "/".join("x%03d"%x for x in g[:-1])+("/" if len(g)>1 else "")+"%03d"%g[-1]
SAN=re.compile(rb"\x82([\x01-\x7f])")
def work(i):
    d=urllib.request.urlopen(base+"tile/data/"+path(i),timeout=60).read()
    if d[:2]==b"\x1f\x8b": d=gzip.decompress(d)
    names=set()
    for m in SAN.finditer(d):
        k=m.group(1)[0];s=d[m.end():m.end()+k]
        if b"." in s and all(48<=b<=122 or b in (45,46) for b in s):
            names.add(s.decode().lower().lstrip("*.").removeprefix("www."))
    return names
last=size//256-1-offset
allnames=set()
with ThreadPoolExecutor(16) as ex:
    for n in ex.map(work,range(last-ntiles+1,last+1)): allnames|=n
regs=set()
for n in allnames:
    p=n.split(".")
    regs.add(".".join(p[-3:]) if len(p)>=3 and p[-2] in ("com","co","org","net") and len(p[-1])==2 else ".".join(p[-2:]))
cats={"baby":"baby","kinderwagen":"kinderwagen","earplug":"earplug","oordop":"oordop","bottle":"bottle","drinkfles":"drinkfles","trinkflasche":"trinkflasche","wallet":"wallet","portemonnee":"portemonnee","outlet":"outlet","korting":"korting","sale":"sale","shop":"shop","store":"store"}
c=collections.Counter()
for r in regs:
    for k in cats:
        if k in r: c[k]+=1
print("names",len(allnames),"registrable",len(regs))
for k,v in c.most_common(): print(k,v)
open("/tmp/ct_regs_sample.txt","w").write("\n".join(sorted(regs)))
