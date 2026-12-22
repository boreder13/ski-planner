#!/usr/bin/env python3
"""Recreate the large generated sources (vendor libraries and resort data) from the built index.html,
so only the small hand-written sources need to live in git. Run automatically by build.py when missing."""
import os, re
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
h = open(os.path.join(R, "index.html"), encoding="utf-8").read()
n = open(os.path.join(R, "ios-app/www/index.html"), encoding="utf-8").read()
os.makedirs(os.path.join(R, "src/vendor"), exist_ok=True)
def save(p, t): os.makedirs(os.path.dirname(os.path.join(R, p)), exist_ok=True); open(os.path.join(R, p), "w", encoding="utf-8").write(t)
for m in re.finditer(r"<script>(.*?)</script>", h, re.S):
    b = m.group(1)
    if b.startswith("/* @preserve\n * Leaflet"): save("src/vendor/leaflet.js", b)
    elif b.startswith("// https://d3js.org"): save("src/vendor/d3.js", b)
    elif b.startswith("window.WORLD="): save("src/vendor/world.js", b)
    elif "Three.js Authors" in b[:200]: save("src/vendor/three.js", b)
    elif b.startswith("window.RESORT_DATA="):
        r = re.match(r"window\.RESORT_DATA=window\.RESORT_DATA\|\|\{\};RESORT_DATA\.(\w+)=function\(\)\{\n", b)
        body = b[r.end():b.rfind("\n};")]
        parts = re.split(r"\n(?=window\.(?:DEMDATA|BASEMAP)=)", body)
        for part in parts:
            name = "skidata.js" if part.startswith("window.SKIDATA") else "dem.js" if part.startswith("window.DEMDATA") else "base.js"
            save(f"src/resorts/{r.group(1)}/{name}", part)
m = re.search(r"<script>(/\*! Capacitor.*?)</script>", n, re.S)
if m: save("src/vendor/capacitor.js", m.group(1))
print("extracted vendor libraries and resort data")
