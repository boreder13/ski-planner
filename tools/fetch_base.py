#!/usr/bin/env python3
"""Fetch base-map features (land cover, water, roads, buildings, places) from the OSM API in tiles."""
import json, os, time, urllib.request, urllib.error, concurrent.futures as cf
S, W, N, E = map(float, os.environ.get("BBOX", "45.84,7.56,46.045,7.83").split(","))
STEP = 0.02
D = os.environ.get("OUTDIR") or os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(D, "basetiles"); os.makedirs(OUT, exist_ok=True)
AREA_NAT = {"glacier","bare_rock","scree","wood","water","grassland","heath","shingle","scrub","wetland"}
AREA_LU = {"forest","residential","meadow","grass","commercial","retail","industrial","reservoir","basin"}
ROADS = {"motorway","trunk","primary","secondary","tertiary","unclassified","residential","living_street","service","pedestrian","track","path","footway"}
def keep(t):
    return (t.get("natural") in AREA_NAT or t.get("landuse") in AREA_LU or "building" in t or
            t.get("highway") in ROADS or t.get("waterway") in ("river","stream") or t.get("railway") in ("rail","narrow_gauge"))
def keep_node(t):
    return (t.get("place") in ("town","village","hamlet","locality","isolated_dwelling","neighbourhood","suburb") and t.get("name")) or \
           (t.get("natural") in ("peak","saddle","glacier","water") and t.get("name")) or (t.get("mountain_pass")=="yes" and t.get("name"))
def fetch(b, depth=0):
    s, w, n, e = b
    path = os.path.join(OUT, "%.4f_%.4f_%.4f_%.4f.json" % b)
    if os.path.exists(path): return
    url = "https://api.openstreetmap.org/api/0.6/map.json?bbox=%.5f,%.5f,%.5f,%.5f" % (w, s, e, n)
    for a in range(5):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "ski-day-planner/1.0 (personal base map extract)"})
            with urllib.request.urlopen(req, timeout=180) as r: js = json.load(r)
            break
        except urllib.error.HTTPError as ex:
            if ex.code == 400 and depth < 4:
                ms, mw = (s+n)/2, (w+e)/2
                for sub in ((s,w,ms,mw),(s,mw,ms,e),(ms,w,n,mw),(ms,mw,n,e)): fetch(sub, depth+1)
                return
            time.sleep(8*(a+1))
        except Exception: time.sleep(5*(a+1))
    else: raise RuntimeError(url)
    els = js["elements"]; nodes = {x["id"]: x for x in els if x["type"]=="node"}
    rels = [x for x in els if x["type"]=="relation" and keep(x.get("tags") or {}) and (x.get("tags") or {}).get("type")=="multipolygon"]
    member = {m["ref"] for r in rels for m in r.get("members",[]) if m["type"]=="way"}
    out = {"ways": [], "rels": [], "nodes": []}
    for x in els:
        t = x.get("tags") or {}
        if x["type"]=="way" and (keep(t) or x["id"] in member):
            g = [[round(nodes[i]["lat"],6), round(nodes[i]["lon"],6)] for i in x["nodes"] if i in nodes]
            if len(g) >= 2: out["ways"].append({"id": x["id"], "t": t if keep(t) else {}, "g": g, "closed": x["nodes"][0]==x["nodes"][-1]})
        elif x["type"]=="node" and keep_node(t):
            out["nodes"].append({"lat": x["lat"], "lon": x["lon"], "t": t})
    out["rels"] = [{"id": r["id"], "t": r["tags"], "m": [[m["ref"], m.get("role","")] for m in r["members"] if m["type"]=="way"]} for r in rels]
    json.dump(out, open(path, "w"))
boxes = []
s = S
while s < N - 1e-9:
    w = W
    while w < E - 1e-9:
        boxes.append((round(s,4), round(w,4), round(min(s+STEP,N),4), round(min(w+STEP,E),4))); w += STEP
    s += STEP
with cf.ThreadPoolExecutor(3) as ex:
    for i, _ in enumerate(ex.map(fetch, boxes)):
        if i % 10 == 0: print(i, len(boxes), flush=True)
print("done")
