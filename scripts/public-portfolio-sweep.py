#!/usr/bin/env python3
"""Read-only site source sweep. Report missing local paths/anchors, not external permissions."""
import json, re, sys
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit, unquote
root=Path(".").resolve()
class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True); self.ids=set(); self.links=[]; self.h1=0; self.main=0
    def handle_starttag(self, tag, attrs):
        d=dict(attrs)
        if "id" in d: self.ids.add(d["id"])
        if tag=="h1": self.h1+=1
        if tag=="main": self.main+=1
        for k in ("href","src","poster"):
            if d.get(k): self.links.append(d[k])
pages={}
for path in sorted(root.glob("*.html")):
    p=Page(); p.feed(path.read_text(encoding="utf-8")); pages[path]=p
missing=[]; structure=[]; n=0
for path,p in pages.items():
    if path.name!="404.html" and (p.h1!=1 or p.main!=1):
        structure.append({"page":path.name,"h1":p.h1,"main":p.main})
    for target in p.links:
        u=urlsplit(target)
        if u.scheme or u.netloc: continue
        dest=(root / unquote(u.path).lstrip("/")) if u.path.startswith("/") else (path.parent / unquote(u.path)) if u.path else path
        dest=dest.resolve()
        if dest.is_dir(): dest=dest/"index.html"
        n+=1
        if not dest.exists():
            missing.append({"page":path.name,"target":target,"issue":"missing local file"})
        elif u.fragment and dest in pages and unquote(u.fragment) not in pages[dest].ids:
            missing.append({"page":path.name,"target":target,"issue":"missing local anchor"})
report={"root_html_pages":len(pages),"local_references_checked":n,"missing":missing,"structure":structure}
print(json.dumps(report,indent=2))
# Report all historical defects; only newly added routes are hard gates here.
new={"product-development.html","communications.html"}
if any(x["page"] in new for x in missing+structure): sys.exit(1)
