#!/usr/bin/env python3
"""Enforce analytics coverage and the privacy exclusions for public templates."""
from pathlib import Path
from html.parser import HTMLParser
class Scripts(HTMLParser):
    def __init__(self,html):
        super().__init__(); self.s=[]; self.feed(html)
    def handle_starttag(self,tag,attrs):
        if tag=="script": self.s.append(dict(attrs))
root=list(sorted(Path(".").glob("*.html")))
for path in root:
    scripts=Scripts(path.read_text(encoding="utf-8")).s
    config=[i for i,s in enumerate(scripts) if s.get("src","").lstrip("/")=="assets/config.js"]
    site=[i for i,s in enumerate(scripts) if s.get("src","").lstrip("/")=="assets/site.js"]
    assert len(config)==len(site)==1 and config[0]<site[0],f"{path}: analytics config must precede shared script exactly once"
    assert all("defer" in scripts[i] for i in config+site),f"{path}: scripts must be deferred"
    assert not any("googletagmanager.com" in s.get("src","") for s in scripts),f"{path}: direct analytics loader"
for path in [Path("assets/Trinity-Index.html"),*Path("tools").glob("*.html")]:
    scripts=Scripts(path.read_text(encoding="utf-8")).s
    assert not any(any(x in s.get("src","") for x in ["assets/site.js","assets/config.js","googletagmanager.com","google-analytics.com"]) for s in scripts),f"{path}: sensitive/offline template must remain untracked"
print(f"PASS: {len(root)} public root templates configured for consent-gated analytics; offline index and retired tools excluded.")
