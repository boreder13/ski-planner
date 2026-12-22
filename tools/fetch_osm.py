#!/usr/bin/env python3
"""Download the ski area from the OSM API in tiles, keep only ski-relevant features, write Overpass-style raw/*.json."""
import json, os, sys, time, urllib.request, urllib.error, concurrent.futures as cf, re

S, W, N, E = map(float, os.environ.get("BBOX", "45.84,7.56,46.045,7.83").split(","))
STEP = 0.02
D = os.environ.get("OUTDIR") or os.path.dirname(os.path.abspath(__file__))
TILES = os.path.join(D, "tiles"); os.makedirs(TILES, exist_ok=True)
RAW = os.path.join(D, "raw"); os.makedirs(RAW, exist_ok=True)

def keep_way(t):
    return (t.get("piste:type") == "downhill" or
            (t.get("aerialway") and t["aerialway"] not in ("station", "pylon", "goods", "zip_line")) or
            t.get("railway") == "funicular" or (t.get("railway") and t.get("rack")) or
            t.get("aerialway") == "station")
def keep_node(t):
    return (t.get("aerialway") == "station" or
            (re.match(r"^(restaurant|cafe|bar|fast_food)$", t.get("amenity", "")) and t.get("name")) or
            (t.get("tourism") == "alpine_hut" and t.get("name")) or
            (t.get("natural") == "peak" and t.get("name") and t.get("ele")))

def fetch(b, depth=0):
    s, w, n, e = b
    path = os.path.join(TILES, "%.4f_%.4f_%.4f_%.4f.json" % b)
    if os.path.exists(path):
        return [path]
    url = "https://api.openstreetmap.org/api/0.6/map.json?bbox=%.5f,%.5f,%.5f,%.5f" % (w, s, e, n)
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "ski-day-planner/1.0 (one-off personal extract)"})
            with urllib.request.urlopen(req, timeout=180) as r:
                js = json.load(r)
            break
        except urllib.error.HTTPError as ex:
            if ex.code == 400 and depth < 4:  # too many nodes -> split
                ms, mw = (s + n) / 2, (w + e) / 2
                out = []
                for sub in ((s, w, ms, mw), (s, mw, ms, e), (ms, w, n, mw), (ms, mw, n, e)):
                    out += fetch(sub, depth + 1)
                return out
            if ex.code in (429, 509, 503, 504):
                time.sleep(10 * (attempt + 1)); continue
            raise
        except Exception:
            time.sleep(5 * (attempt + 1))
    else:
        raise RuntimeError("failed " + url)
    els = js["elements"]
    nodes = {x["id"]: x for x in els if x["type"] == "node"}
    keep = {"ways": [], "rels": [], "nodes": []}
    for x in els:
        t = x.get("tags") or {}
        if x["type"] == "way" and keep_way(t):
            geom = [{"lat": nodes[i]["lat"], "lon": nodes[i]["lon"]} for i in x["nodes"] if i in nodes]
            if len(geom) == len(x["nodes"]):
                keep["ways"].append({"type": "way", "id": x["id"], "tags": t, "nodes": x["nodes"], "geometry": geom})
        elif x["type"] == "relation" and t.get("route") == "piste":
            keep["rels"].append({"type": "relation", "id": x["id"], "tags": t, "members": x.get("members", [])})
        elif x["type"] == "node" and keep_node(t):
            keep["nodes"].append({"type": "node", "id": x["id"], "lat": x["lat"], "lon": x["lon"], "tags": t})
    json.dump(keep, open(path, "w"))
    return [path]

tiles = []
lat = S
while lat < N - 1e-9:
    lon = W
    while lon < E - 1e-9:
        tiles.append((round(lat, 4), round(lon, 4), round(min(lat + STEP, N), 4), round(min(lon + STEP, E), 4)))
        lon += STEP
    lat += STEP
print("tiles", len(tiles), flush=True)
paths = []
with cf.ThreadPoolExecutor(3) as ex:
    for i, ps in enumerate(ex.map(fetch, tiles)):
        paths += ps
        if i % 20 == 0: print(i, flush=True)

ways, rels, nodes = {}, {}, {}
for p in paths:
    k = json.load(open(p))
    for x in k["ways"]: ways[x["id"]] = x
    for x in k["rels"]: rels[x["id"]] = x
    for x in k["nodes"]: nodes[x["id"]] = x
# split station areas (ways tagged aerialway=station) into "nodes" list with center
pts = list(nodes.values())
real_ways = []
for w in ways.values():
    if w["tags"].get("aerialway") == "station":
        g = w["geometry"]; pts.append({"type": "way", "id": w["id"], "tags": w["tags"],
            "center": {"lat": sum(p["lat"] for p in g) / len(g), "lon": sum(p["lon"] for p in g) / len(g)}})
    else:
        real_ways.append(w)
json.dump({"elements": real_ways}, open(os.path.join(RAW, "ways.json"), "w"))
json.dump({"elements": list(rels.values())}, open(os.path.join(RAW, "rels.json"), "w"))
json.dump({"elements": pts}, open(os.path.join(RAW, "nodes.json"), "w"))
print("ways", len(real_ways), "rels", len(rels), "pts", len(pts))
