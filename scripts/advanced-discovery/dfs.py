# One-off research helper for docs/ADVANCED_DISCOVERY_PLAN.md (2026-12-10). Not app code; run with python3 -I.
import sys,json,os,time,base64,urllib.request
A="Basic "+base64.b64encode(f"{os.environ['DATAFORSEO_LOGIN']}:{os.environ['DATAFORSEO_PASSWORD']}".encode()).decode()
def call(path,body=None):
    r=urllib.request.Request("https://api.dataforseo.com/v3/"+path,data=json.dumps(body).encode() if body is not None else None,headers={"Authorization":A,"Content-Type":"application/json"})
    return json.load(urllib.request.urlopen(r,timeout=120))
def balance(): return call("appendix/user_data")["tasks"][0]["result"][0]["money"]["balance"]
if __name__=="__main__":
    cmd=sys.argv[1]
    if cmd=="bal": print(balance())
    if cmd=="post":  # file with [{"path":..., "tag":..., "body":{...}}]
        jobs=json.load(open(sys.argv[2])); ids={}
        if os.path.exists(sys.argv[3]): ids=json.load(open(sys.argv[3]))
        for j in jobs:
            if j["tag"] in ids: continue
            r=call(j["path"]+"/task_post",[dict(j["body"],tag=j["tag"])])
            t=r["tasks"][0]; print(j["tag"],t["status_code"],t["status_message"],t.get("cost"))
            if t["status_code"]==20100: ids[j["tag"]]={"id":t["id"],"path":j["path"]}
        json.dump(ids,open(sys.argv[3],"w"),indent=1)
    if cmd=="get":
        ids=json.load(open(sys.argv[2])); outd=sys.argv[3]; os.makedirs(outd,exist_ok=True); left=0
        for tag,v in ids.items():
            f=f"{outd}/{tag}.json"
            if os.path.exists(f): continue
            r=call(v["path"]+"/task_get/advanced/"+v["id"]); t=r["tasks"][0]
            if t["status_code"] in (40601,40602): left+=1; continue
            json.dump(t,open(f,"w"))
        print("left",left)
