#!/usr/bin/env python3
"""Public document continuity. No private links, credentials or external writes."""
import json, os, re, subprocess
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit, parse_qs
HOST="https://trinitycontinuum.com"
ROOT=Path(".").resolve()
REG="assets/document-routes.json"
class Page(HTMLParser):
    def __init__(self, html):
        super().__init__(); self.ids=set(); self.index=[]; self.links=[]; self.active=None; self.legacy=None
        self.feed(html)
    def handle_starttag(self, tag, attrs):
        a=dict(attrs)
        if a.get("id"): self.ids.add(a["id"])
        if tag=="li" and a.get("data-index-id"): self.active=a["data-index-id"]
        if "data-legacy-route" in a: self.legacy=a["data-legacy-route"]
        if tag=="a" and a.get("href"):
            self.links.append(a["href"])
            if self.active: self.index.append((self.active,a["href"]))
    def handle_endtag(self, tag):
        if tag=="li": self.active=None
def local(path):
    assert isinstance(path,str) and path.startswith("/") and not path.startswith("//"),path
    assert not re.search(r"[\x00-\x20\\%]",path),path
    u=urlsplit(path)
    assert not u.netloc and not u.scheme and re.fullmatch(r"/[a-zA-Z0-9/_\.-]+\.html",u.path),path
    assert ".." not in u.path.split("/") and "." not in u.path.split("/"),path
    if u.query:
        assert u.path=="/gold-request.html" and parse_qs(u.query) in ({"package":["investor"]},{"package":["engineering"]},{"package":["library"]}),path
    if u.fragment: assert re.fullmatch(r"[a-zA-Z0-9_-]+",u.fragment),path
    p=(ROOT/u.path.lstrip("/")).resolve(); assert p.is_relative_to(ROOT),path
    return p,u
def read(p): return Page(p.read_text(encoding="utf-8"))
def git(*args): return subprocess.check_output(["git",*args],text=True)
reg=json.loads(Path(REG).read_text()); assert reg["schema"]==1 and reg["canonical"]==HOST
entries=reg["entries"]; legacy=reg["legacy"]; by_id={}; paths=set()
for e in entries:
    ident=e["id"]; assert re.fullmatch(r"[a-z0-9-]+",ident) and ident not in by_id
    assert e["status"]=="current" and e["audience"] in ("Public","Controlled review entrance")
    assert e["path"] not in paths; paths.add(e["path"]); by_id[ident]=e
    p,u=local(e["path"]); assert p.is_file(),e["path"]
    if u.fragment: assert u.fragment in read(p).ids,e["path"]
for e in legacy:
    path=e["path"]; assert path not in paths,path; paths.add(path)
    assert e["status"] in ("superseded","withdrawn") and e.get("reason") and re.fullmatch(r"\d{4}-\d{2}-\d{2}",e["effective"])
    successor=e.get("successor"); assert successor in by_id if e["status"]=="superseded" else successor is None
    p,u=local(path); assert p.is_file(),f"Retain old route or a compatibility notice: {path}"
    pg=read(p)
    if u.fragment: assert u.fragment in pg.ids,path
    else: assert pg.legacy==path,path
    if successor: assert by_id[successor]["path"] in pg.links or HOST+by_id[successor]["path"] in pg.links,path
expected=[(e["id"],HOST+e["path"]) for e in entries]
for name in ("document-index.html","assets/Trinity-Index.html"):
    assert read(Path(name)).index==expected,f"Index differs from registry: {name}"
    assert reg["revision"] in Path(name).read_text(),name
assert "/document-index.html" in read(Path("404.html")).links
base=os.getenv("BASE_SHA","")
if base and re.fullmatch(r"[a-f0-9]{40}",base) and subprocess.run(["git","cat-file","-e",base],capture_output=True).returncode==0:
    old_paths=git("ls-tree","-r","--name-only",base).splitlines()
    removed=[p for p in old_paths if (p.startswith("assets/") or p.startswith("tools/") or ("/" not in p and p.endswith(".html"))) and not Path(p).is_file()]
    assert not removed,f"Published paths must be retained; no silent deletions: {removed}"
    if REG in old_paths:
        old=json.loads(git("show",base+":"+REG))
        current_by_path={e["path"]:e for e in entries}
        legacy_by_path={e["path"]:e for e in legacy}
        for e in old["entries"]+old["legacy"]:
            assert e["path"] in current_by_path or e["path"] in legacy_by_path,f"Unrecorded retired route: {e['path']}"
        assert all(current_by_path.get(e["path"],{}).get("id",e["id"])==e["id"] for e in old["entries"] if e["path"] in current_by_path),"Stable index identity changed"
        if reg!=old: assert reg["revision"]!=old["revision"],"Advance index revision when registry changes"
    print("PASS: existing public file paths preserved; prior registered routes retained or explicitly mapped.")
print(f"PASS: {len(entries)} current access routes, {len(legacy)} verified legacy mappings, matching online/downloadable indexes.")
