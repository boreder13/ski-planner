#!/usr/bin/env python3
"""Fetch Matterhorn Ski Paradise pistes/lifts from Overpass and build a compact data.js for the map."""
import json, math, sys, urllib.request, urllib.parse, os, collections

BBOX = tuple(map(float, os.environ.get("BBOX", "45.84,7.56,46.045,7.83").split(",")))  # S, W, N, E
_D = os.environ.get("OUTDIR") or os.path.dirname(__file__)
OUT = os.path.join(_D, "data.js")
RAW = os.path.join(_D, "raw")
os.makedirs(RAW, exist_ok=True)

def overpass(q, name):
    path = os.path.join(RAW, name)
    if os.path.exists(path) and "--refresh" not in sys.argv:
        return json.load(open(path))
    data = urllib.parse.urlencode({"data": q}).encode()
    req = urllib.request.Request("https://overpass-api.de/api/interpreter", data=data,
                                 headers={"User-Agent": "ski-day-planner/1.0"})
    with urllib.request.urlopen(req, timeout=300) as r:
        js = json.load(r)
    json.dump(js, open(path, "w"))
    return js

b = "(%s,%s,%s,%s)" % BBOX
q_ways = f"""[out:json][timeout:240];
(
  way["piste:type"="downhill"]{b};
  way["aerialway"]["aerialway"!~"^(station|pylon|goods|zip_line)$"]{b};
  way["railway"="funicular"]{b};
  way["railway"]["rack"]{b};
);
out tags geom qt;"""
q_rel = f"""[out:json][timeout:120];
relation["route"="piste"]{b};
out tags members qt;"""
q_nodes = f"""[out:json][timeout:120];
(
  node["aerialway"="station"]{b};
  way["aerialway"="station"]{b};
  node["amenity"~"^(restaurant|cafe|bar|fast_food)$"]["name"]{b};
  node["tourism"="alpine_hut"]["name"]{b};
  node["natural"="peak"]["name"]["ele"]{b};
);
out tags center qt;"""

ways = overpass(q_ways, "ways.json")["elements"]
rels = overpass(q_rel, "rels.json")["elements"]
pts = overpass(q_nodes, "nodes.json")["elements"]
print("ways", len(ways), "rels", len(rels), "pts", len(pts))

# relation tag inheritance for pistes
inherit = collections.defaultdict(dict)
for r in rels:
    t = r.get("tags", {})
    if t.get("piste:type") not in (None, "downhill"):
        continue
    for m in r.get("members", []):
        if m["type"] == "way":
            d = inherit[m["ref"]]
            for k_src, k_dst in (("name", "name"), ("piste:name", "name"), ("ref", "ref"), ("piste:ref", "ref"),
                                 ("piste:difficulty", "diff")):
                if t.get(k_src) and k_dst not in d:
                    d[k_dst] = t[k_src]

def hav(a, b):
    R = 6371000
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))

# vertices
vid = {}
coords = []
def V(nid, lat, lon):
    if nid not in vid:
        vid[nid] = len(coords)
        coords.append((round(lat, 5), round(lon, 5)))
    return vid[nid]

station_nodes = {p["id"]: p for p in pts if p.get("tags", {}).get("aerialway") == "station" and p["type"] == "node"}

runs, lifts, areas = [], [], []
for w in ways:
    t = w.get("tags", {})
    g = w.get("geometry") or []
    nodes = w.get("nodes") or []
    if len(g) < 2 or len(nodes) != len(g):
        continue
    if t.get("piste:type") == "downhill":
        inh = inherit.get(w["id"], {})
        name = t.get("name") or t.get("piste:name") or inh.get("name") or ""
        ref = t.get("piste:ref") or t.get("ref") or inh.get("ref") or ""
        diff = t.get("piste:difficulty") or inh.get("diff") or ""
        if t.get("piste:grooming") == "backcountry" and diff not in ("expert", "freeride", "extreme"):
            diff = "freeride"
        closed = nodes[0] == nodes[-1]
        if closed and (t.get("area") == "yes" or len(nodes) > 3 and not t.get("piste:oneway")):
            areas.append({"id": w["id"], "n": name, "d": diff,
                          "g": [[round(p["lat"], 5), round(p["lon"], 5)] for p in g]})
            continue
        vs = [V(n, p["lat"], p["lon"]) for n, p in zip(nodes, g)]
        runs.append({"id": w["id"], "n": name, "r": ref, "d": diff, "v": vs,
                     "gr": t.get("piste:grooming", ""), "ow": t.get("piste:oneway", "")})
    else:
        kind = t.get("aerialway") or ("funicular" if t.get("railway") == "funicular" else "railway")
        vs = [V(n, p["lat"], p["lon"]) for n, p in zip(nodes, g)]
        # stops = first, last and any station nodes on the way
        stops = [0] + [i for i, n in enumerate(nodes[1:-1], 1) if n in station_nodes] + [len(nodes) - 1]
        dur = t.get("aerialway:duration") or ""
        lifts.append({"id": w["id"], "n": t.get("name", ""), "t": kind, "v": vs, "s": stops,
                      "dur": dur, "occ": t.get("aerialway:occupancy", ""),
                      "ref": t.get("ref", ""), "acc": t.get("access", "")})

# Fix piste direction using lift ends: starts near lift tops, ends near lift bottoms.
lift_top = [coords[l["v"][-1]] for l in lifts if l["t"] not in ("magic_carpet",)]
lift_bot = [coords[l["v"][0]] for l in lifts if l["t"] not in ("magic_carpet",)]
def near(pt, arr, d=120):
    return any(abs(pt[0]-a[0]) < 0.002 and abs(pt[1]-a[1]) < 0.003 and hav(pt, a) < d for a in arr)
fixed = 0
for r in runs:
    a, z = coords[r["v"][0]], coords[r["v"][-1]]
    score = 0
    if near(a, lift_bot): score -= 1
    if near(z, lift_top): score -= 1
    if near(a, lift_top): score += 1
    if near(z, lift_bot): score += 1
    if score < 0:
        r["v"].reverse(); fixed += 1
print("runs", len(runs), "lifts", len(lifts), "areas", len(areas), "reversed", fixed)

# transfer links: way endpoints to any vertex of another routable way within 45 m
owner = collections.defaultdict(set)
for i, r in enumerate(runs):
    for v in r["v"]: owner[v].add(("r", i))
for i, l in enumerate(lifts):
    for s in l["s"]: owner[l["v"][s]].add(("l", i))
grid = collections.defaultdict(list)
CELL = 0.0006
for v in owner:
    la, lo = coords[v]
    grid[(int(la / CELL), int(lo / CELL))].append(v)
ends = set()
for r in runs: ends.update((r["v"][0], r["v"][-1]))
for l in lifts:
    for s in l["s"]: ends.add(l["v"][s])
links = set()
for v in ends:
    la, lo = coords[v]
    gx, gy = int(la / CELL), int(lo / CELL)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for u in grid[(gx + dx, gy + dy)]:
                if u == v or owner[u] & owner[v]:
                    continue
                d = hav(coords[v], coords[u])
                if d < 45:
                    links.add((min(u, v), max(u, v), round(d)))
links = [list(x) for x in links]
print("vertices", len(coords), "links", len(links))

# points of interest
village_centres = json.loads(os.environ.get("VILLAGES", "[[46.0207,7.7491,900],[45.9345,7.6305,500],[45.877,7.624,500],[45.994,7.757,0]]"))
pois = []
seen = set()
for p in pts:
    t = p.get("tags", {})
    lat = p.get("lat") or (p.get("center") or {}).get("lat")
    lon = p.get("lon") or (p.get("center") or {}).get("lon")
    if lat is None: continue
    name = t.get("name")
    if not name: continue
    if t.get("aerialway") == "station":
        kind = "station"
    elif t.get("natural") == "peak":
        kind = "peak"
    else:
        kind = "food"
        if any(hav((lat, lon), (a, b)) < r for a, b, r in village_centres if r):
            continue
    key = (kind, name, round(lat, 3), round(lon, 3))
    if key in seen: continue
    seen.add(key)
    pois.append({"k": kind, "n": name, "ll": [round(lat, 5), round(lon, 5)], "e": t.get("ele", "")})
print("pois", len(pois), collections.Counter(p["k"] for p in pois))

data = {"bbox": BBOX, "c": coords, "runs": runs, "lifts": lifts, "areas": areas, "links": links, "pois": pois,
        "osm": "OpenStreetMap contributors (ODbL)"}
with open(OUT, "w") as f:
    f.write("window.SKIDATA=" + json.dumps(data, separators=(",", ":"), ensure_ascii=False) + ";")
print("wrote", OUT, os.path.getsize(OUT))
