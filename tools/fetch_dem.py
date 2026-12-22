#!/usr/bin/env python3
"""Download AWS Terrain Tiles (terrarium) for the ski area and write a compact elevation grid dem.js."""
import math, io, os, base64, struct, urllib.request
from PIL import Image
import numpy as np

S, W, N, E = map(float, os.environ.get("BBOX", "45.84,7.56,46.045,7.83").split(","))
Z = 13
D = os.environ.get("OUTDIR") or os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(D, "demtiles"); os.makedirs(CACHE, exist_ok=True)

def tile_xy(lat, lon, z):
    n = 2 ** z
    x = (lon + 180) / 360 * n
    y = (1 - math.log(math.tan(math.radians(lat)) + 1 / math.cos(math.radians(lat))) / math.pi) / 2 * n
    return x, y

x0, y0 = tile_xy(N, W, Z); x1, y1 = tile_xy(S, E, Z)
tx0, ty0, tx1, ty1 = int(x0), int(y0), int(x1), int(y1)
cols, rows = tx1 - tx0 + 1, ty1 - ty0 + 1
mosaic = np.zeros((rows * 256, cols * 256), dtype=np.float32)
for ty in range(ty0, ty1 + 1):
    for tx in range(tx0, tx1 + 1):
        p = os.path.join(CACHE, f"{Z}_{tx}_{ty}.png")
        if not os.path.exists(p):
            url = f"https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{Z}/{tx}/{ty}.png"
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "ski-planner/1.0"}), timeout=60) as r:
                open(p, "wb").write(r.read())
        a = np.asarray(Image.open(p).convert("RGB"), dtype=np.float32)
        elev = a[:, :, 0] * 256 + a[:, :, 1] + a[:, :, 2] / 256 - 32768
        mosaic[(ty - ty0) * 256:(ty - ty0 + 1) * 256, (tx - tx0) * 256:(tx - tx0 + 1) * 256] = elev
print("tiles", cols * rows, "mosaic", mosaic.shape)

# resample to a regular lat/lon grid (~40 m)
NX, NY = int(os.environ.get('NX', 520)), int(os.environ.get('NY', 560))
lons = np.linspace(W, E, NX); lats = np.linspace(N, S, NY)  # row 0 = north
grid = np.zeros((NY, NX), dtype=np.float32)
for j, lat in enumerate(lats):
    _, py = tile_xy(lat, W, Z)
    for i, lon in enumerate(lons):
        px, _ = tile_xy(lat, lon, Z)
        fx, fy = (px - tx0) * 256 - 0.5, (py - ty0) * 256 - 0.5
        ix, iy = int(math.floor(fx)), int(math.floor(fy)); dx, dy = fx - ix, fy - iy
        ix = min(max(ix, 0), mosaic.shape[1] - 2); iy = min(max(iy, 0), mosaic.shape[0] - 2)
        v = (mosaic[iy, ix] * (1 - dx) * (1 - dy) + mosaic[iy, ix + 1] * dx * (1 - dy) +
             mosaic[iy + 1, ix] * (1 - dx) * dy + mosaic[iy + 1, ix + 1] * dx * dy)
        grid[j, i] = v
grid = np.clip(np.round(grid), 0, 9000).astype("<i2")
print("elev range", grid.min(), grid.max())
b64 = base64.b64encode(grid.tobytes()).decode()
open(os.path.join(D, "dem.js"), "w").write(
    "window.DEMDATA={s:%s,w:%s,n:%s,e:%s,nx:%d,ny:%d,b64:\"%s\"};" % (S, W, N, E, NX, NY, b64))
np.save(os.path.join(D, "dem.npy"), grid)
print("dem.js", os.path.getsize(os.path.join(D, "dem.js")))
