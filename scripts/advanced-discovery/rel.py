# One-off research helper for docs/ADVANCED_DISCOVERY_PLAN.md (2026-12-10). Not app code; run with python3 -I.
import sys,subprocess,re,json,socket
out={}
for d in open(sys.argv[1]).read().split():
    r={"domain":d}
    try: r["ips"]=sorted(set(a[4][0] for a in socket.getaddrinfo(d,443,socket.AF_INET)))
    except Exception: r["ips"]=[]; out[d]=r; continue
    p=subprocess.run(["curl","-sL","-m","25","--max-filesize","3000000","-A","Mozilla/5.0","-w","\n__CODE__%{http_code} %{url_effective}","https://"+d+"/"],capture_output=True)
    h=p.stdout.decode("utf8","replace"); m=re.search(r"__CODE__(\d+) (\S+)$",h); r["code"]=m.group(1) if m else None; r["final"]=m.group(2) if m else None
    t=re.search(r"<title[^>]*>(.*?)</title>",h,re.S|re.I); r["title"]=t.group(1).strip()[:90] if t else None
    ids=set()
    for pat,k in [(r"([a-z0-9-]+)\.myshopify\.com","shopify"),(r"\b(G-[A-Z0-9]{8,12})\b","ga4"),(r"\b(GTM-[A-Z0-9]{5,8})\b","gtm"),(r"\b(UA-\d{5,10}-\d+)\b","ua"),(r"fbq\('init',\s*'(\d+)'","fbpixel"),(r"\"shopId\"\s*:\s*(\d+)","shopid"),(r"Shopify\.theme\s*=\s*\{\"name\":\"([^\"]+)\"","theme"),(r"<meta name=\"generator\" content=\"([^\"]+)\"","generator"),(r"/(wp-content/themes/[a-z0-9_-]+)","wptheme"),(r"(shoplazza|shopyy|shopline|ueeshop|funpinpin|woocommerce)","platform")]:
        for v in set(re.findall(pat,h)): ids.add(f"{k}:{v}")
    r["ids"]=sorted(ids)[:25]; r["len"]=len(h)
    out[d]=r
json.dump(out,open(sys.argv[2],"w"),indent=1)
