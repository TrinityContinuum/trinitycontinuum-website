#!/usr/bin/env python3
"""Validate the public publication register and preserve links during its installation."""
from html.parser import HTMLParser
from pathlib import Path
from collections import Counter
import datetime, os, re, subprocess
class Page(HTMLParser):
    def __init__(self, text):
        super().__init__(); self.links=Counter(); self.notices=[]; self.marker=0; self.script=False
        self.feed(text)
    def handle_starttag(self, tag, attrs):
        a=dict(attrs)
        for key in ("href","src","poster","action"):
            if a.get(key): self.links[(tag,key,a[key])]+=1
        if tag=="a" and "data-revision-nav" in a and a.get("href")=="updates.html": self.marker+=1
        if tag=="script" and a.get("src")=="assets/updates.js": self.script=True
        if "data-update-id" in a: self.notices.append(a)
pages={p.name:Page(p.read_text()) for p in Path(".").glob("*.html")}
assert "updates.html" in pages
for name,page in pages.items():
    if name=="404.html":
        assert page.links[("a","href","/updates.html")]
    else:
        assert page.marker==1 and page.script, f"{name}: missing revision navigation or script"
seen=set()
for notice in pages["updates.html"].notices:
    ident=notice["data-update-id"]; assert re.fullmatch(r"[0-9]{8}-[a-z0-9-]+",ident)
    datetime.datetime.strptime(ident[:8],"%Y%m%d")
    assert ident not in seen, ident
    seen.add(ident)
    for target in notice.get("data-pages","").split(): assert target in pages, target
assert seen and "https://trinitycontinuum.com/updates.html" in Path("sitemap.xml").read_text()
base=os.getenv("BASE_SHA","")
if base and re.fullmatch(r"[a-f0-9]{40}",base) and subprocess.run(["git","cat-file","-e",base],capture_output=True).returncode==0:
    changed=subprocess.check_output(["git","diff","--name-only",base,"HEAD"],text=True).splitlines()
    public=[p for p in changed if ("/" not in p and p.endswith(".html")) or p.startswith("assets/") or p=="sitemap.xml"]
    first_install=subprocess.run(["git","cat-file","-e",base+":updates.html"],capture_output=True).returncode!=0
    if first_install:
        oldpaths=subprocess.check_output(["git","ls-tree","--name-only",base],text=True).splitlines()
        for name in oldpaths:
            if not name.endswith(".html"): continue
            assert name in pages, f"Removed route: {name}"
            old=Page(subprocess.check_output(["git","show",base+":"+name],text=True))
            assert not old.links-pages[name].links, f"Removed references: {name}: {old.links-pages[name].links}"
        print("PASS: all existing root HTML routes and href/src/poster/action references retained.")
    if public and "updates.html" not in public:
        print("::warning::Public release changed files without editing the revision register. Assess whether a public notice is warranted.")
    if os.getenv("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"],"a") as out:
            out.write("## Public revision continuity\n")
            out.write(f"Validated {len(pages)} root pages and {len(seen)} public notices.\n\n")
            out.write(f"Public source paths affected: {len(public)}. Review material changes for a dated, approved notice; never generate public claims automatically from Git metadata.\n")
print(f"PASS: {len(pages)} root HTML pages; {len(seen)} unique public revision notices.")
