#!/usr/bin/env python3
"""Anonymous, read-only production acceptance. No credentials, writes or bookings."""
import concurrent.futures as cf
import hashlib, json, os, time
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit, unquote
from urllib.request import Request, urlopen

HOST = "https://trinitycontinuum.com"
ROOT = Path(".").resolve()
SHA = os.environ.get("GITHUB_SHA","current")
class Links(HTMLParser):
    def __init__(self):
        super().__init__(); self.links = []
    def handle_starttag(self, tag, attrs):
        for k,v in attrs:
            if k in ("href","src","poster") and v: self.links.append(v)
paths = {"/": ROOT/"index.html", "/sitemap.xml": ROOT/"sitemap.xml"}
for f in sorted(ROOT.glob("*.html")):
    if f.name == "404.html": continue
    path = "/"+f.name
    paths[path]=f
    p=Links(); p.feed(f.read_text(encoding="utf-8"))
    for raw in p.links:
        u=urlsplit(urljoin(HOST+path,raw))
        if u.scheme!="https" or u.netloc!="trinitycontinuum.com": continue
        local=(ROOT/unquote(u.path).lstrip("/")).resolve()
        if local.is_dir(): local=local/"index.html"
        if local.is_relative_to(ROOT) and local.is_file(): paths[u.path or "/"]=local
for name in ("assets/media-catalog.json","assets/media-catalog.js","gold-request.html","media.html","publications.html"):
    paths["/"+name]=ROOT/name

def check(item):
    path,local=item
    expected=local.read_bytes()
    outcomes=[]
    for suffix in ("","?release="+SHA):
        try:
            req=Request(HOST+path+suffix,headers={"Cache-Control":"no-cache","Accept-Encoding":"identity","User-Agent":"Trinity-live-release-acceptance/1.0"})
            with urlopen(req,timeout=20) as res:
                status=res.status
                actual=res.read(len(expected)+1)
                same=(actual==expected)
                outcomes.append((status==200 and same, f"{path}{suffix} HTTP {status} exact_bytes={same} sha256={hashlib.sha256(actual).hexdigest()}"))
        except Exception as e:
            outcomes.append((False,f"{path}{suffix} {type(e).__name__}: {e}"))
    return outcomes

for attempt in range(3):
    with cf.ThreadPoolExecutor(max_workers=5) as pool:
        results=[v for pair in pool.map(check,sorted(paths.items())) for v in pair]
    bad=[s for ok,s in results if not ok]
    if not bad: break
    print("Live release attempt",attempt+1,"mismatches:",len(bad))
    if attempt<2: time.sleep(12)
for ok,s in results: print(("PASS " if ok else "FAIL ")+s)
print(f"Live exact-source results: {sum(ok for ok,_ in results)}/{len(results)} URL checks across {len(paths)} paths")
# Read-only booking availability evidence, separate from the static release result.
try:
    req=Request("https://trinity-independent-booking.jackspurewater.workers.dev/api/open-group/slots",
        headers={"Origin":HOST,"Accept":"application/json","User-Agent":"Trinity-live-release-acceptance/1.0"})
    with urlopen(req,timeout=20) as res:
        j=json.load(res)
        print("Open-group public availability:",json.dumps({"http":res.status,"enabled":j.get("enabled"),"slots":len(j["slots"]) if isinstance(j.get("slots"),list) else None,"cors":res.headers.get("Access-Control-Allow-Origin")}))
except Exception as e: print("Open-group availability UNVERIFIED:",type(e).__name__,str(e))
if bad: raise SystemExit("Live exact-source acceptance incomplete")
