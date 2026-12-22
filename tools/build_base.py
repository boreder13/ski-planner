#!/usr/bin/env python3
"""Render a winter topo base map (land cover, shaded relief, contours, water, roads, buildings)
into a WebP tile pyramid (z11-z15) and write base.js with the tiles and place labels."""
import json, glob, math, os, io, base64, sys
import numpy as np
from PIL import Image
from scipy import ndimage
from shapely.geometry import Polygon, LineString, MultiPolygon, box, mapping
from shapely.ops import polygonize, linemerge, unary_union
from shapely.geometry.polygon import orient
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.path import Path
from matplotlib.patches import PathPatch
from matplotlib.collections import LineCollection

D = os.environ.get("OUTDIR") or os.path.dirname(os.path.abspath(__file__))
S, W, N, E = map(float, os.environ.get("BBOX", "45.84,7.56,46.045,7.83").split(","))
ZMIN, ZMAX = 11, int(os.environ.get("ZMAX", 15))
QUALITY = int(os.environ.get("Q", 70))
BBOX = box(W, S, E, N)

# ---------------- OSM ----------------
ways, rels, nodes = {}, {}, {}
for f in glob.glob(f"{D}/basetiles/*.json"):
    d = json.load(open(f))
    for w in d["ways"]: ways[w["id"]] = w
    for r in d["rels"]: rels[r["id"]] = r
    for n in d["nodes"]: nodes[(round(n["lat"], 6), round(n["lon"], 6))] = n

def cls_area(t):
    n, lu = t.get("natural"), t.get("landuse")
    if n == "glacier": return "glacier"
    if n in ("water",) or lu in ("reservoir", "basin"): return "water"
    if n == "bare_rock": return "rock"
    if n in ("scree", "shingle"): return "scree"
    if n == "wood" or lu == "forest": return "forest"
    if n in ("scrub", "heath"): return "scrub"
    if n in ("grassland", "wetland") or lu in ("meadow", "grass"): return "grass"
    if lu in ("residential", "commercial", "retail", "industrial"): return "town"
    if "building" in t: return "building"
    return None

def ll(g): return [(p[1], p[0]) for p in g]  # (lon, lat)

areas = {k: [] for k in ("glacier", "water", "rock", "scree", "forest", "scrub", "grass", "town", "building")}
names = []  # (class, name, geometry) for labels
member_ids = set()
for r in rels.values():
    c = cls_area(r["t"])
    if not c: continue
    outer, inner = [], []
    for ref, role in r["m"]:
        w = ways.get(ref)
        if not w or len(w["g"]) < 2: continue
        member_ids.add(ref)
        (inner if role == "inner" else outer).append(LineString(ll(w["g"])))
    polys = list(polygonize(linemerge(outer))) if outer else []
    holes = list(polygonize(linemerge(inner))) if inner else []
    if not polys: continue
    g = unary_union(polys)
    if holes: g = g.difference(unary_union(holes))
    g = g.buffer(0).intersection(BBOX.buffer(0.01))
    if g.is_empty: continue
    areas[c].append(g)
    if r["t"].get("name"): names.append((c, r["t"]["name"], g))
for w in ways.values():
    t = w["t"]; c = cls_area(t)
    if not c or not w["closed"] or len(w["g"]) < 4: continue
    try: g = Polygon(ll(w["g"])).buffer(0)
    except Exception: continue
    g = g.intersection(BBOX.buffer(0.01))
    if g.is_empty: continue
    areas[c].append(g)
    if t.get("name") and c in ("glacier", "water"): names.append((c, t["name"], g))
print({k: len(v) for k, v in areas.items()})

ROADCLS = {"motorway": "main", "trunk": "main", "primary": "main", "secondary": "main", "tertiary": "main",
           "unclassified": "minor", "residential": "minor", "living_street": "minor", "service": "minor", "pedestrian": "minor",
           "track": "track", "path": "path", "footway": "path"}
lines = {"main": [], "minor": [], "track": [], "path": [], "river": [], "stream": [], "rail": []}
for w in ways.values():
    t = w["t"]
    if t.get("highway") in ROADCLS and t.get("area") != "yes": lines[ROADCLS[t["highway"]]].append(ll(w["g"]))
    elif t.get("waterway") == "river": lines["river"].append(ll(w["g"]))
    elif t.get("waterway") == "stream": lines["stream"].append(ll(w["g"]))
    elif t.get("railway") in ("rail", "narrow_gauge"): lines["rail"].append(ll(w["g"]))
print({k: len(v) for k, v in lines.items()})

# ---------------- projection ----------------
def gx(lon, z): return (np.asarray(lon) + 180) / 360 * 256 * 2 ** z
def gy(lat, z):
    la = np.radians(np.asarray(lat))
    return (1 - np.log(np.tan(la) + 1 / np.cos(la)) / math.pi) / 2 * 256 * 2 ** z
def lat_of(py, z):
    n = math.pi - 2 * math.pi * py / (256 * 2 ** z)
    return math.degrees(math.atan(math.sinh(n)))

# ---------------- DEM (z13 terrarium mosaic) ----------------
DZ = 13
tx0 = int(gx(W, DZ) // 256); tx1 = int(gx(E, DZ) // 256)
ty0 = int(gy(N, DZ) // 256); ty1 = int(gy(S, DZ) // 256)
mos = np.zeros(((ty1 - ty0 + 1) * 256, (tx1 - tx0 + 1) * 256), np.float32)
for ty in range(ty0, ty1 + 1):
    for tx in range(tx0, tx1 + 1):
        a = np.asarray(Image.open(f"{D}/demtiles/{DZ}_{tx}_{ty}.png").convert("RGB"), np.float32)
        mos[(ty - ty0) * 256:(ty - ty0 + 1) * 256, (tx - tx0) * 256:(tx - tx0 + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
mos = ndimage.gaussian_filter(mos, 0.8)

def dem_at(z, X0, Y0, w, h):
    """Elevation grid for global pixel window at zoom z (cubic resample of the z13 mosaic)."""
    f = 2 ** (DZ - z)
    xs = (X0 + np.arange(w) + 0.5) * f - tx0 * 256 - 0.5
    ys = (Y0 + np.arange(h) + 0.5) * f - ty0 * 256 - 0.5
    if f > 1:  # downsampling: pre-blur
        src = ndimage.gaussian_filter(mos, f / 2.5)
    else: src = mos
    yy, xx = np.meshgrid(ys, xs, indexing="ij")
    return ndimage.map_coordinates(src, [yy, xx], order=3 if f < 1 else 1, mode="nearest").astype(np.float32)

# ---------------- styling ----------------
PAL = {"open": "#f7f9fb", "grass": "#eef3e3", "scrub": "#e1e9d1", "forest": "#b3cea0", "scree": "#e7e2d9", "rock": "#d5cec5",
       "glacier": "#e2f0fb", "town": "#ece4d8", "building": "#ab9b8c", "water": "#a3cbea"}

def poly_path(geoms, z, X0, Y0):
    verts, codes = [], []
    def ring(coords):
        c = np.asarray(coords)
        x = gx(c[:, 0], z) - X0; y = gy(c[:, 1], z) - Y0
        verts.extend(zip(x, y)); codes.extend([Path.MOVETO] + [Path.LINETO] * (len(c) - 2) + [Path.CLOSEPOLY])
    for g in geoms:
        for p in (g.geoms if hasattr(g, "geoms") else [g]):
            if not isinstance(p, Polygon) or p.is_empty: continue
            p = orient(p, 1.0); ring(p.exterior.coords)
            for i in p.interiors: ring(i.coords)
    return Path(verts, codes) if verts else None

def segs(lst, z, X0, Y0):
    out = []
    for c in lst:
        c = np.asarray(c); out.append(np.column_stack([gx(c[:, 0], z) - X0, gy(c[:, 1], z) - Y0]))
    return out

def render(z):
    X0 = int(gx(W, z) // 256) * 256; X1 = (int(gx(E, z) // 256) + 1) * 256
    Y0 = int(gy(N, z) // 256) * 256; Y1 = (int(gy(S, z) // 256) + 1) * 256
    w, h = X1 - X0, Y1 - Y0
    k = 2 ** (z - 15)  # line scale relative to z15
    def fig():
        f = plt.figure(figsize=(w / 72, h / 72), dpi=72); ax = f.add_axes([0, 0, 1, 1]); ax.set_xlim(0, w); ax.set_ylim(h, 0); ax.axis("off")
        f.patch.set_alpha(0); return f, ax
    def grab(f):
        f.canvas.draw(); a = np.asarray(f.canvas.buffer_rgba()).astype(np.float32) / 255; plt.close(f); return a
    # --- layer 1: land cover fills (get shaded)
    f, ax = fig()
    ax.add_patch(plt.Rectangle((0, 0), w, h, color=PAL["open"], lw=0))
    for c in ("grass", "scrub", "forest", "scree", "rock", "town", "glacier"):
        p = poly_path(areas[c], z, X0, Y0)
        if p: ax.add_patch(PathPatch(p, facecolor=PAL[c], edgecolor="none", lw=0, antialiased=True))
    # glacier & forest edges
    p = poly_path(areas["glacier"], z, X0, Y0)
    if p: ax.add_patch(PathPatch(p, facecolor="none", edgecolor="#7fb3dc", lw=max(.5, 1.6 * k ** .5), alpha=.8))
    p = poly_path(areas["forest"], z, X0, Y0)
    if p and z >= 13: ax.add_patch(PathPatch(p, facecolor="none", edgecolor="#8fb07b", lw=.6, alpha=.7))
    base = grab(f)[..., :3]
    # --- hillshade
    dem = dem_at(z, X0, Y0, w, h)
    lat_mid = (S + N) / 2
    res = 156543.03 * math.cos(math.radians(lat_mid)) / 2 ** z
    dy, dx = np.gradient(dem, res)
    slope = np.arctan(np.hypot(dx, dy)); aspect = np.arctan2(-dx, dy)
    az, alt = math.radians(315), math.radians(45)
    hs = np.sin(alt) * np.cos(slope) + np.cos(alt) * np.sin(slope) * np.cos(az - aspect - math.pi / 2)
    # second soft light from N for multi-directional feel
    az2 = math.radians(360)
    hs2 = np.sin(alt) * np.cos(slope) + np.cos(alt) * np.sin(slope) * np.cos(az2 - aspect - math.pi / 2)
    shade = np.clip(0.7 * hs + 0.3 * hs2, 0, 1)
    flat = math.sin(alt)
    f_ = np.clip(1.0 + (shade - flat) * 0.95, 0.42, 1.12)
    img = base.copy()
    img[..., 0] *= f_ * 0.97 + 0.03
    img[..., 1] *= f_ * 0.985 + 0.015
    img[..., 2] *= f_ + (1 - f_) * 0.25  # blue-ish shadows
    img = np.clip(img, 0, 1)
    # --- layer 2: contours, water, roads, buildings (drawn on top, not shaded)
    f, ax = fig()
    step, major = (200, 1000) if z <= 11 else (100, 500) if z == 12 else (50, 250) if z <= 14 else (25, 100)
    lo, hi = int(dem.min() // step * step), int(dem.max() // step * step + step)
    gmask = None
    levels = np.arange(lo, hi + step, step)
    minor = [l for l in levels if l % major]; majors = [l for l in levels if l % major == 0]
    cmin = ax.contour(dem, levels=minor, colors="#a98b6c", linewidths=max(.35, .7 * k ** .3), alpha=.42)
    cmaj = ax.contour(dem, levels=majors, colors="#8f6f50", linewidths=max(.6, 1.2 * k ** .3), alpha=.6)
    if z >= 14:
        ax.clabel(cmaj, fmt="%d", fontsize=8 if z == 14 else 9, inline=True, inline_spacing=2, colors="#7a5c40")
    over = grab(f)
    # contours on glacier in blue: recolor where glacier mask
    f, ax = fig()
    p = poly_path(areas["glacier"], z, X0, Y0)
    if p: ax.add_patch(PathPatch(p, facecolor="k", edgecolor="none"))
    gm = grab(f)[..., 3] > .5
    a = over[..., 3]
    tint = np.array([0.36, 0.6, 0.82], np.float32)
    over[gm, :3] = over[gm, :3] * 0 + tint
    img = img * (1 - a[..., None]) + over[..., :3] * a[..., None]
    # water, rivers, roads, buildings
    f, ax = fig()
    lw = lambda base_w, minw=.4: max(minw, base_w * k ** .6)
    if z >= 13: ax.add_collection(LineCollection(segs(lines["stream"], z, X0, Y0), colors="#7fb6e0", linewidths=lw(1.1, .4), capstyle="round"))
    ax.add_collection(LineCollection(segs(lines["river"], z, X0, Y0), colors="#7fb6e0", linewidths=lw(3.2, .9), capstyle="round"))
    p = poly_path(areas["water"], z, X0, Y0)
    if p: ax.add_patch(PathPatch(p, facecolor=PAL["water"], edgecolor="#6fa8d6", lw=lw(.9, .3)))
    if z >= 14: ax.add_collection(LineCollection(segs(lines["track"], z, X0, Y0), colors="#b39a7d", linewidths=lw(1.1, .5), linestyles=(0, (4, 2.5)), alpha=.8))
    ax.add_collection(LineCollection(segs(lines["rail"], z, X0, Y0), colors="#6b7280", linewidths=lw(2.6, .8)))
    if z >= 13:
        mn = segs(lines["minor"], z, X0, Y0)
        ax.add_collection(LineCollection(mn, colors="#a8a29e", linewidths=lw(4.6, 1.1), capstyle="round", joinstyle="round"))
        ax.add_collection(LineCollection(mn, colors="#ffffff", linewidths=lw(3.0, .6), capstyle="round", joinstyle="round"))
    mj = segs(lines["main"], z, X0, Y0)
    ax.add_collection(LineCollection(mj, colors="#a08f6b", linewidths=lw(7, 1.6), capstyle="round", joinstyle="round"))
    ax.add_collection(LineCollection(mj, colors="#fbe9a6", linewidths=lw(5, 1.0), capstyle="round", joinstyle="round"))
    if z >= 13:
        p = poly_path(areas["building"], z, X0, Y0)
        if p: ax.add_patch(PathPatch(p, facecolor=PAL["building"], edgecolor="#85766a" if z >= 15 else "none", lw=.4))
    top = grab(f)
    a = top[..., 3]
    img = img * (1 - a[..., None]) + top[..., :3] * a[..., None]
    # alpha: only inside the data bbox
    xs = X0 + np.arange(w) + .5; ys = Y0 + np.arange(h) + .5
    inx = (xs >= gx(W, z)) & (xs <= gx(E, z)); iny = (ys >= gy(N, z)) & (ys <= gy(S, z))
    alpha = (iny[:, None] & inx[None, :]).astype(np.float32)
    rgba = np.dstack([img, alpha])
    return (rgba * 255 + .5).astype(np.uint8), X0, Y0

tiles, total = {}, 0
for z in range(ZMIN, ZMAX + 1):
    arr, X0, Y0 = render(z)
    im = Image.fromarray(arr, "RGBA")
    if z == 13: im.save(f"{D}/base_z13.png")
    n = 0
    for ty in range(arr.shape[0] // 256):
        for tx in range(arr.shape[1] // 256):
            t = im.crop((tx * 256, ty * 256, tx * 256 + 256, ty * 256 + 256))
            al = np.asarray(t)[..., 3]
            if al.max() == 0: continue
            b = io.BytesIO()
            if al.min() == 255: t.convert("RGB").save(b, "WEBP", quality=QUALITY, method=6)
            else: t.save(b, "WEBP", quality=QUALITY, method=6)
            tiles[f"{z}/{X0 // 256 + tx}/{Y0 // 256 + ty}"] = base64.b64encode(b.getvalue()).decode()
            n += 1; total += len(b.getvalue())
    print("z", z, "tiles", n, "bytes so far", total, flush=True)

# ---------------- labels ----------------
labels = []
for n in nodes.values():
    t = n["t"]; nm = t.get("name")
    if not nm: continue
    ll_ = [round(n["lat"], 5), round(n["lon"], 5)]
    pl = t.get("place")
    if pl in ("town", "village"): labels.append({"ll": ll_, "t": nm, "c": "village", "z": 0})
    elif pl == "hamlet": labels.append({"ll": ll_, "t": nm, "c": "hamlet", "z": 13.5})
    elif pl in ("locality", "isolated_dwelling"): labels.append({"ll": ll_, "t": nm, "c": "locality", "z": 15})
    elif t.get("natural") == "peak":
        try: e = float(str(t.get("ele", "")).split()[0].replace(",", "."))
        except Exception: e = 0
        labels.append({"ll": ll_, "t": "▲ " + nm + (f" {round(e)}" if e else ""), "c": "peak", "z": 12.5 if e > 4000 else 13.5 if e > 3300 else 14.5, "e": e})
    elif t.get("natural") == "saddle" or t.get("mountain_pass") == "yes":
        labels.append({"ll": ll_, "t": "◇ " + nm, "c": "pass", "z": 14.5})
seen = set()
for c, nm, g in sorted(names, key=lambda x: -x[2].area):
    if (c, nm) in seen: continue
    seen.add((c, nm)); p = g.representative_point()
    m2 = g.area * (111000 * 77500)
    if c == "glacier" and m2 > 2e5: labels.append({"ll": [round(p.y, 5), round(p.x, 5)], "t": nm, "c": "glacier", "z": 12.5 if m2 > 3e6 else 13.5 if m2 > 6e5 else 14.5})
    if c == "water" and m2 > 3e3: labels.append({"ll": [round(p.y, 5), round(p.x, 5)], "t": nm, "c": "lake", "z": 13.5 if m2 > 1e5 else 15})
print("labels", len(labels))
out = "window.BASEMAP={minZ:%d,maxZ:%d,bounds:[[%f,%f],[%f,%f]],labels:%s,tiles:%s};" % (
    ZMIN, ZMAX, S, W, N, E, json.dumps(labels, ensure_ascii=False, separators=(",", ":")), json.dumps(tiles, separators=(",", ":")))
open(f"{D}/base.js", "w").write(out)
print("base.js", len(out))
