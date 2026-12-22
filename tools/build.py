#!/usr/bin/env python3
"""Bundle src/ into the single-file web app (index.html) and the native app copy (ios-app/www/index.html)."""
import os, re, sys
REPO = W = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if not os.path.exists(os.path.join(W, "src/vendor/leaflet.js")):
    import subprocess; subprocess.run([sys.executable, os.path.join(W, "tools/extract.py")], check=True)
RESORTS = sorted(d for d in os.listdir(os.path.join(W, "src/resorts")) if os.path.isdir(os.path.join(W, "src/resorts", d)))
rd = lambda p: open(os.path.join(W, p), encoding="utf-8").read()
def resort_block(r):
    base = f"src/resorts/{r}"
    body = rd(f"{base}/skidata.js") + "\n" + rd(f"{base}/dem.js") + "\n" + rd(f"{base}/base.js")
    return f"<script>window.RESORT_DATA=window.RESORT_DATA||{{}};RESORT_DATA.{r}=function(){{\n{body}\n}};</script>"
def build(native):
    h = rd("src/shell.html")
    parts = {"leaflet.js": rd("src/vendor/leaflet.js"), "d3.js": rd("src/vendor/d3.js"), "world.js": rd("src/vendor/world.js"),
             "three.js": rd("src/vendor/three.js"), "resorts.js": rd("src/resorts.js"), "app.js": rd("src/app.js")}
    for k, v in parts.items():
        h = h.replace(f"/*@@{k}@@*/", v)
    h = h.replace("/*@@resorts_data@@*/", "\n".join(resort_block(r) for r in RESORTS))
    if native:
        h = h.replace('<link rel="manifest" href="manifest.webmanifest">', "")
        i = h.find("<script>")
        h = h[:i] + "<script>" + rd("src/vendor/capacitor.js") + "</script>\n" + h[i:]
        h = h.replace("turn on 📡 GPS and the 🏂 follows you automatically (tap", "turn on 📡 GPS and the 🏂 follows you automatically, even with the screen locked (tap")
    return h
open(os.path.join(REPO, "index.html"), "w", encoding="utf-8").write(build(False))
open(os.path.join(REPO, "ios-app/www/index.html"), "w", encoding="utf-8").write(build(True))
print("web", os.path.getsize(os.path.join(REPO, "index.html")), "native", os.path.getsize(os.path.join(REPO, "ios-app/www/index.html")))
