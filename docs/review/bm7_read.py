"""Read the national-border line of a georeferenced standard map along one border run (BM-7).

Usage (run from the directory holding the map rasters):
  python docs/review/bm7_read.py SECTIONS.json FIT_OUT.json FIT_NAME BORDER.geojson OUT.json

SECTIONS.json  {"bandColor": "2187"|"0470", "sections": [{id, adm0_a3, from: [lon, lat], to: [lon, lat]}]}
FIT_OUT.json   output of docs/review/bzdt_georef.py for the same raster (its config names the image)
BORDER.geojson the built border layer (data-build/basemap/border.geojson) whose adm0_a3 run is compared

For each section: snap from/to to the nearest vertices of the adm0_a3 border run, take the run
between them (the reference), project it to pixels with the fit, and trace the map's border line
(black pixels, RGB < 90, within 12 px of the lavender band) from the start pixel to the end pixel
by a least-cost path (cost 1 + 4/(1 + distance-to-edge) on black pixels, 40 elsewhere so a river
drawn over the border is bridged). The path is simplified (Douglas-Peucker, 0.75 px) and converted
to lon/lat (5 decimals). Reports the reading-vs-reference distances (km, both directions) and
the share of path pixels that were not black.
"""
import json, sys
import numpy as np
from PIL import Image
from pyproj import Proj
from scipy import ndimage as ndi
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree

Image.MAX_IMAGE_PIXELS = None
sec_cfg = json.load(open(sys.argv[1]))
out = json.load(open(sys.argv[2]))
fit_name = sys.argv[3]
border = json.load(open(sys.argv[4]))
P = Proj(out['config']['projections'][fit_name])
M = np.array(out['fits'][fit_name]['M'])
inv = np.linalg.inv(M[:2])
img = Image.open(out['config']['image']).convert('RGB')
MARGIN = 40


def ll2px(ll):
    ll = np.asarray(ll, float)
    x, y = P(ll[:, 0], ll[:, 1])
    return (np.c_[x, y] - M[2]) @ inv


def px2ll(px):
    q = np.c_[np.asarray(px, float), np.ones(len(px))] @ M
    lon, lat = P(q[:, 0], q[:, 1], inverse=True)
    return np.c_[lon, lat]


def km_xy(ll, lat0):
    ll = np.asarray(ll, float)
    return np.c_[ll[:, 0] * 111.32 * np.cos(np.radians(lat0)), ll[:, 1] * 110.57]


def densify(xy, step):
    pts = [xy[0]]
    for a, b in zip(xy[:-1], xy[1:]):
        k = max(int(np.ceil(np.hypot(*(b - a)) / step)), 1)
        pts.extend(a + (b - a) * t for t in np.linspace(0, 1, k + 1)[1:])
    return np.array(pts)


def seg_dist(p, xy):
    # nearest distance from points p to the polyline xy densified every 0.05 km
    return cKDTree(densify(xy, 0.05)).query(p)[0]


def stats(d):
    return {'median': round(float(np.median(d)), 2), 'p90': round(float(np.percentile(d, 90)), 2), 'max': round(float(d.max()), 2)}


def rdp(pts, tol):
    if len(pts) < 3:
        return pts
    a, b = pts[0], pts[-1]
    ab = b - a
    n = np.hypot(*ab) or 1.0
    d = np.abs(ab[0] * (pts[:, 1] - a[1]) - ab[1] * (pts[:, 0] - a[0])) / n
    i = int(np.argmax(d))
    if d[i] <= tol:
        return np.array([a, b])
    return np.vstack([rdp(pts[: i + 1], tol)[:-1], rdp(pts[i:], tol)])


def run_of(adm0):
    for f in border['features']:
        if f['properties'].get('adm0_a3') == adm0 and f['geometry']['type'] == 'LineString':
            yield np.array(f['geometry']['coordinates'], float)


res = {'fit': fit_name, 'image': out['config']['image'], 'coastKm': out['fits'][fit_name]['coastKm'], 'sections': {}}
for s in sec_cfg['sections']:
    best = None
    for run in run_of(s['adm0_a3']):
        i = int(np.argmin(np.hypot(*(run - s['from']).T)))
        j = int(np.argmin(np.hypot(*(run - s['to']).T)))
        dd = np.hypot(*(run[i] - s['from'])) + np.hypot(*(run[j] - s['to']))
        if best is None or dd < best[0]:
            best = (dd, run, i, j)
    _, run, i, j = best
    ref = run[i: j + 1] if i <= j else run[j: i + 1][::-1]
    rpx = ll2px(ref)
    x0, y0 = np.floor(rpx.min(0)).astype(int) - MARGIN
    x1, y1 = np.ceil(rpx.max(0)).astype(int) + MARGIN
    a = np.asarray(img.crop((x0, y0, x1, y1))).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    black = (r < 90) & (g < 90) & (b < 90)
    if sec_cfg.get('bandColor', '2187') == '0470':
        band = (b > 165) & (r > 110) & (r < 200) & (g < 200) & ((b - r) > 25)
    else:
        band = (b > 200) & (r > 120) & (r < 215) & (g < 215) & ((b - r) > 25)
    black &= ndi.binary_dilation(band, iterations=12)
    dt = ndi.distance_transform_edt(black)
    cost = np.where(black, 1 + 4 / (1 + dt), 40.0)
    h, w = cost.shape
    idx = np.arange(h * w).reshape(h, w)
    rows, cols, vals = [], [], []
    for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1)):
        ya, yb = max(0, -dy), h - max(0, dy)
        xa, xb = max(0, -dx), w - max(0, dx)
        u = idx[ya:yb, xa:xb].ravel()
        v = idx[ya + dy:yb + dy, xa + dx:xb + dx].ravel()
        c = (cost[ya:yb, xa:xb].ravel() + cost[ya + dy:yb + dy, xa + dx:xb + dx].ravel()) / 2 * np.hypot(dy, dx)
        rows += [u, v]; cols += [v, u]; vals += [c, c]
    G = coo_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), shape=(h * w, h * w)).tocsr()
    by, bx = np.nonzero(black)
    def snap(p):
        k = int(np.argmin((bx - (p[0] - x0)) ** 2 + (by - (p[1] - y0)) ** 2))
        return by[k] * w + bx[k], float(np.hypot(bx[k] - (p[0] - x0), by[k] - (p[1] - y0)))
    src, sd = snap(rpx[0])
    dst, ed = snap(rpx[-1])
    _, pred = dijkstra(G, indices=src, return_predecessors=True)
    path = [dst]
    while path[-1] != src:
        path.append(pred[path[-1]])
    path = path[::-1]
    pxy = np.c_[np.array(path) % w, np.array(path) // w].astype(float)
    offblack = float(1 - black.ravel()[path].mean())
    simp = rdp(pxy, 0.75) + [x0, y0]
    ll = np.round(px2ll(simp), 5)
    lat0 = float(ref[:, 1].mean())
    A = densify(km_xy(ll, lat0), 0.2)
    B = densify(km_xy(ref, lat0), 0.2)
    res['sections'][s['id']] = {
        'adm0_a3': s['adm0_a3'],
        'refFrom': [round(float(v), 7) for v in ref[0]], 'refTo': [round(float(v), 7) for v in ref[-1]],
        'refVertices': int(len(ref)), 'window': [int(x0), int(y0), int(x1), int(y1)],
        'snapPx': {'start': round(sd, 1), 'end': round(ed, 1)},
        'offBlackShare': round(offblack, 4), 'pathPx': len(path),
        'readingToRefKm': stats(seg_dist(A, B)), 'refToReadingKm': stats(seg_dist(B, A)),
        'px': np.round(simp, 1).tolist(), 'lonlat': ll.tolist(),
    }
    print(s['id'], 'n', len(ll), 'snap', round(sd, 1), round(ed, 1), 'offblack %.3f' % offblack,
          'read→ref', res['sections'][s['id']]['readingToRefKm'], 'ref→read', res['sections'][s['id']]['refToReadingKm'])
json.dump(res, open(sys.argv[5], 'w'), indent=1)
