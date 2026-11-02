#!/usr/bin/env python3
"""TR-41 胶州湾裁定（option ①）：北方 1111 接缝门禁海面层 = 底图海 ∪ 谭图 CCTS ad1111 z12 所示海面。

生成 data-src/regimes/territory/upstream/tan-atlas/ccts-ad1111-z12-sea.json（入库，门禁读）。
只能把底图陆地改成海，不能把底图海改成陆地；只在实际抓到的瓦片范围内生效。

海面判定（谭图白底即海）：CCTS ad1111 z12 瓦片为 RGB + tRNS 透明色（253,253,253），透明像元 = 谭图无陆地着色 = 海面。
只用列表内瓦片（缓存中存在的 z12 瓦片，116–123°E、34.5–42.5°N、与底图海岸线 0.05° 缓冲相交）；
缺抓瓦片不参与（该处保持底图海岸线）。连通规则：透明像元 8 连通成分，成分在底图海（land.geojson 之外）
中的面积 ≥ MIN_SEA_OVERLAP_KM2 才保留（与底图海相连）；内陆孤立白块丢弃。矢量化：rasterio.features.shapes
（像元边界，0.5 px Douglas–Peucker 简化），瓦片像元坐标 → Web Mercator → EPSG:4326，坐标 6 位小数。

用法：python3 scripts/tools/ccts-sea-mask.py [tileCacheDir=/tmp/cctsprobe] && npx prettier --write <输出文件>
依赖：numpy、scipy、rasterio、shapely ≥ 2、pyproj、Pillow；先 npm run data:build 生成 data-build/basemap/land.geojson。
"""
import glob, hashlib, json, math, os, re, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
import rasterio.features
import shapely
from shapely.geometry import shape, box, mapping
from shapely.ops import unary_union
from shapely.prepared import prep
import pyproj

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CACHE = sys.argv[1] if len(sys.argv) > 1 else '/tmp/cctsprobe'
OUT = os.path.join(ROOT, 'data-src/regimes/territory/upstream/tan-atlas/ccts-ad1111-z12-sea.json')
LAND = os.path.join(ROOT, 'data-build/basemap/land.geojson')
Z = 12
WINDOW = (116.0, 34.5, 123.0, 42.5)
COAST_BUFFER_DEG = 0.05
TRNS = (253, 253, 253)
MIN_SEA_OVERLAP_KM2 = 0.01
SIMPLIFY_PX = 0.5
GEOD = pyproj.Geod(ellps='WGS84')


def tile_box(x, y):
    n = 2 ** Z
    lat = lambda t: math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * t / n))))
    return box(x / n * 360 - 180, lat(y + 1), (x + 1) / n * 360 - 180, lat(y))


def px2ll(X, Y):
    n = 256 * 2 ** Z
    return X / n * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * Y / n))))


def km2(g):
    return abs(GEOD.geometry_area_perimeter(g)[0]) / 1e6


def main():
    land_raw = open(LAND, 'rb').read()
    land = unary_union([shape(f['geometry']) for f in json.loads(land_raw)['features']])
    land = land.intersection(box(WINDOW[0] - 0.2, WINDOW[1] - 0.2, WINDOW[2] + 0.2, WINDOW[3] + 0.2))
    coast = prep(land.boundary.buffer(COAST_BUFFER_DEG))
    tiles = []
    for p in glob.glob(os.path.join(CACHE, f't_{Z}_*_*.png')):
        x, y = map(int, re.findall(r't_\d+_(\d+)_(\d+)\.png$', p)[0])
        b = tile_box(x, y).bounds
        if b[0] < WINDOW[0] or b[2] > WINDOW[2] or b[1] < WINDOW[1] or b[3] > WINDOW[3]:
            continue
        if coast.intersects(tile_box(x, y)):
            tiles.append((x, y))
    tiles.sort()
    xs = [t[0] for t in tiles]; ys = [t[1] for t in tiles]
    x0, y0, x1, y1 = min(xs), min(ys), max(xs), max(ys)
    H, W = (y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256
    sea = np.zeros((H, W), bool)
    sha = hashlib.sha256()
    n_transparent = 0
    for x, y in tiles:
        path = os.path.join(CACHE, f't_{Z}_{x}_{y}.png')
        raw = open(path, 'rb').read(); sha.update(f'{x},{y}:'.encode()); sha.update(hashlib.sha256(raw).digest())
        a = np.array(Image.open(path).convert('RGBA'))
        t = a[..., 3] == 0
        n_transparent += bool(t.all())
        sea[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = t
    lab, n = ndi.label(sea, structure=np.ones((3, 3), bool))
    feats = []; dropped = []
    to_ll = lambda X, Y: px2ll(X + x0 * 256, Y + y0 * 256)
    extent = unary_union([tile_box(x, y) for x, y in tiles])
    inner = extent.buffer(-1e-6, join_style='mitre')  # 1e-6° 取整最多外移 5e-7°
    polys_by = {}
    for geom, v in rasterio.features.shapes(lab.astype(np.int32), mask=lab > 0, connectivity=8):
        polys_by.setdefault(int(v), []).append(shape(geom))
    for k, ps in sorted(polys_by.items()):
        g = unary_union(ps).simplify(SIMPLIFY_PX, preserve_topology=True)
        g = shapely.transform(g, lambda c: np.array([to_ll(X, Y) for X, Y in c]))
        g = shapely.make_valid(g).intersection(inner)  # 简化/取整后不越出已抓瓦片
        g = shapely.make_valid(shapely.set_precision(g, 1e-6))
        g = unary_union([p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and not p.is_empty])
        if g.is_empty:
            continue
        outside = km2(g.difference(land)) if g.intersects(land) or True else 0.0
        a = km2(g)
        c = g.representative_point()
        if outside < MIN_SEA_OVERLAP_KM2:
            dropped.append([round(c.x, 4), round(c.y, 4), round(a, 4)])
            continue
        if not g.intersects(land):
            continue  # 整块在底图海内：对门禁无作用，不入库
        feats.append({'type': 'Feature', 'properties': {'kind': 'sea', 'component': k, 'km2': round(a, 3),
                      'km2_in_basemap_sea': round(outside, 3), 'km2_on_basemap_land': round(km2(g.intersection(land)), 3)},
                      'geometry': json.loads(shapely.to_geojson(g))})
    meta = {
        'ruling': 'TR-41 胶州湾 seam 裁定 option ①（牵头方 2026-10-27）：接缝门禁海面 = 底图海岸线以外的海 ∪ 谭图 CCTS z12 所示海面（谭图优先，ADR 0007）',
        'constraints': ['谭图只能把底图陆地改成海，不能把底图海改成陆地', '只在实际抓到的瓦片范围内生效，缺瓦片处保持底图海岸线',
                        '谭图海面成分须与底图海相连（门禁复查，不连即 ERROR）', '无白名单'],
        'layer': 'ad1111', 'zoom': Z, 'tile_schema': 'WMTS Web Mercator（同 ad1111-*-gcp.json）',
        'sea_detection': f'瓦片 PNG tRNS 透明色 {list(TRNS)}（RGBA 转换后 alpha = 0）的像元 = 谭图白底 = 海面；不用颜色阈值，不用墨线',
        'connectivity': f'透明像元 8 连通；成分落在底图海（{os.path.relpath(LAND, ROOT)} 之外）的面积 ≥ {MIN_SEA_OVERLAP_KM2} km² 才保留；整块在底图海内的成分不入库（无作用）',
        'vectorize': f'rasterio.features.shapes 像元边界 → {SIMPLIFY_PX} px Douglas–Peucker（保拓扑）→ Web Mercator 反算 EPSG:4326 → 与已抓瓦片范围（内缩 1e-6°）求交 → 1e-6° 取整',
        'window': list(WINDOW), 'tile_select': f'缓存中存在、整张落在 window 内、与底图海岸线 {COAST_BUFFER_DEG}° 缓冲相交的 z{Z} 瓦片',
        'tiles': [list(t) for t in tiles], 'tile_count': len(tiles), 'tiles_fully_transparent': n_transparent,
        'tiles_sha256': sha.hexdigest(), 'basemap_land_sha256': hashlib.sha256(land_raw).hexdigest(),
        'dropped_components_not_connected': dropped,
        'script': 'scripts/tools/ccts-sea-mask.py',
    }
    json.dump({'type': 'FeatureCollection', 'metadata': meta, 'features': feats}, open(OUT, 'w'), ensure_ascii=False)
    print('tiles', len(tiles), 'components kept', len(feats), 'dropped', len(dropped),
          'on-land km2', round(sum(f['properties']['km2_on_basemap_land'] for f in feats), 2))


if __name__ == '__main__':
    main()
