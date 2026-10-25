"""Georeference a standard-map (bzdt) raster and read the dash-line strokes.

Usage: python docs/review/bzdt_georef.py CONFIG.json OUT.json  (run from the directory holding the map JPG/PNG)

CONFIG keys
  image        RGB raster (PNG/JPG) of the standard map
  crop         [x0, y0, x1, y1] pixel window that holds the frame being fitted
  coastColor   "cyan" (GS(2023)2767) or "pale" (GS(2020)4628)
  coastMask    optional list of [x0, y0, x1, y1] windows (full-image px); only
               coast pixels inside one of them are used (keeps labels out)
  coastLL      [w, s, e, n] lon/lat window of the Natural Earth reference coast
  coastExclude optional [w, s, e, n] windows dropped from it (coasts the map omits)
  controls     [{name, px: [x, y], lonlat: [lon, lat], source}] point controls
  ctrlWeight   weight of each control relative to one coast pixel (default 150)
  projections  {name: proj4 string}; every one is fitted and reported
  dashWindow   [x0, y0, x1, y1] window searched for dash strokes
  bandColor    "2187" (default) or "0470": colour test of the lavender band beside each dash
  dashMinPx    minimum black-pixel count of a stroke (default 150)
  bins         number of polyline vertices per stroke (default 5)
  trim         percent of coast pixels kept per ICP step (default 90)
  points       optional {name: [x, y]} pixels converted to lon/lat with each fit
  coastNearPx  optional: keep only coast pixels within this many pixels of the
               reference coast under the initial similarity fit of the controls
               (drops inland rivers/lakes drawn in the coast colour, BM-7)
Environment: NE_DIR (default data-raw/naturalearth/v5.1.1/).

For each projection: similarity ICP (30 steps) then affine ICP (60 steps)
between coast pixels and the projected reference coast, with the point
controls as weighted pairs; reports coast residuals, control residuals,
leave-one-out control residuals, and each stroke as a lon/lat polyline.
"""
import json, os, sys
import numpy as np
from PIL import Image
from pyproj import Proj
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

Image.MAX_IMAGE_PIXELS = None
cfg = json.load(open(sys.argv[1]))
NE = os.environ.get('NE_DIR', 'data-raw/naturalearth/v5.1.1/')
x0, y0, x1, y1 = cfg['crop']
img = np.asarray(Image.open(cfg['image']).convert('RGB').crop((x0, y0, x1, y1))).astype(int)
r, g, b = img[..., 0], img[..., 1], img[..., 2]
if cfg.get('coastColor', 'cyan') == 'pale':
    coast = (b - r > 40) & (g - r > 25) & (r < 190)
else:
    coast = (r < 140) & (g > 170) & (b > 170)
if cfg.get('coastMask'):
    keep = np.zeros_like(coast)
    for mx0, my0, mx1, my1 in cfg['coastMask']:
        keep[max(my0 - y0, 0):max(my1 - y0, 0), max(mx0 - x0, 0):max(mx1 - x0, 0)] = True
    coast &= keep
cy, cx = np.nonzero(coast)
C = np.c_[cx + x0, cy + y0].astype(float)

# reference coast: NE 10m coastline vertices inside coastLL, densified to ~0.01 deg
w, s, e, n = cfg['coastLL']
ref = []
gj = json.load(open(os.path.join(NE, 'ne_10m_coastline.geojson')))
for feat in gj['features']:
    geom = feat['geometry']
    lines = [geom['coordinates']] if geom['type'] == 'LineString' else geom['coordinates']
    for line in lines:
        pts = np.array(line, float)
        for a_, b_ in zip(pts[:-1], pts[1:]):
            k = max(int(np.hypot(*(b_ - a_)) / 0.01), 1)
            for t in np.linspace(0, 1, k, endpoint=False):
                p = a_ + (b_ - a_) * t
                if w <= p[0] <= e and s <= p[1] <= n and not any(
                    ex[0] <= p[0] <= ex[2] and ex[1] <= p[1] <= ex[3] for ex in cfg.get('coastExclude', [])
                ):
                    ref.append(p)
ref = np.array(ref)

ctrl = cfg.get('controls', [])
CW = float(cfg.get('ctrlWeight', 150))
TRIM = float(cfg.get('trim', 90))


def fit(src, dst, wts, affine):
    sw = np.sqrt(wts)[:, None]
    if affine:
        A = np.c_[src, np.ones(len(src))]
        M, *_ = np.linalg.lstsq(A * sw, dst * sw, rcond=None)
        return M
    # similarity with y flip allowed: x' = a x - b y + c ; y' = -(b x + a y) + d  (image y down)
    X, Y = src[:, 0], src[:, 1]
    rows = np.vstack([np.c_[X, -Y, np.ones_like(X), np.zeros_like(X)], np.c_[-Y, -X, np.zeros_like(X), np.ones_like(X)]])
    rhs = np.r_[dst[:, 0], dst[:, 1]]
    ww = np.r_[wts, wts]
    p, *_ = np.linalg.lstsq(rows * np.sqrt(ww)[:, None], rhs * np.sqrt(ww), rcond=None)
    a, bb, c, d = p
    return np.array([[a, -bb], [-bb, -a], [c, d]])


def apply(M, src):
    return np.c_[src, np.ones(len(src))] @ M


def run(P, controls):
    RX, RY = P(ref[:, 0], ref[:, 1])
    R = np.c_[RX, RY]
    tree = cKDTree(R)
    cpx = np.array([c['px'] for c in controls], float)
    cll = np.array([P(*c['lonlat']) for c in controls], float)
    M = fit(cpx, cll, np.ones(len(cpx)), affine=False)
    Cr = C
    if cfg.get('coastNearPx'):
        d0, _ = tree.query(apply(M, C))
        Cr = C[d0 <= float(cfg['coastNearPx']) * np.sqrt(abs(np.linalg.det(M[:2])))]
    for it in range(90):
        affine = it >= 30
        proj = apply(M, Cr)
        d, j = tree.query(proj)
        keep = d <= np.percentile(d, TRIM)
        src = np.r_[Cr[keep], cpx]
        dst = np.r_[R[j[keep]], cll]
        wts = np.r_[np.ones(keep.sum()), np.full(len(cpx), CW)]
        M = fit(src, dst, wts, affine)
    proj = apply(M, Cr)
    d, _ = tree.query(proj)
    dk = np.sort(d)[: int(len(d) * TRIM / 100)]
    cres = np.hypot(*(apply(M, cpx) - cll).T) if len(cpx) else np.array([])
    return M, dk, cres


def px2ll(P, M, pts):
    q = apply(M, np.asarray(pts, float))
    lon, lat = P(q[:, 0], q[:, 1], inverse=True)
    return np.c_[lon, lat]


# dash strokes: black pixels next to the lavender band
dx0, dy0, dx1, dy1 = cfg['dashWindow']
D = np.asarray(Image.open(cfg['image']).convert('RGB').crop((dx0, dy0, dx1, dy1))).astype(int)
dr, dg, db = D[..., 0], D[..., 1], D[..., 2]
black = (dr < 90) & (dg < 90) & (db < 90)
if cfg.get('bandColor', '2187') == '0470':
    band = (db > 165) & (dr > 110) & (dr < 200) & (dg < 200) & ((db - dr) > 25)
else:
    band = (db > 200) & (dr > 120) & (dr < 215) & (dg < 215) & ((db - dr) > 25)
black &= ndi.binary_dilation(band, iterations=12)
lab, nlab = ndi.label(black, structure=np.ones((3, 3)))
strokes = []
for i in range(1, nlab + 1):
    yy, xx = np.nonzero(lab == i)
    if len(xx) < int(cfg.get('dashMinPx', 150)):
        continue
    pts = np.c_[xx + dx0, yy + dy0].astype(float)
    mu = pts.mean(0)
    u, sv, vt = np.linalg.svd(pts - mu, full_matrices=False)
    if sv[0] < 4 * sv[1]:
        continue
    t = (pts - mu) @ vt[0]
    nb = int(cfg.get('bins', 5))
    edges = np.linspace(t.min(), t.max(), nb + 1)
    poly = []
    for k in range(nb):
        m = (t >= edges[k]) & (t <= edges[k + 1])
        q = pts[m].mean(0)
        poly.append(q)
    # pin the two ends on the extreme pixels along the axis
    poly[0] = pts[t <= np.percentile(t, 1)].mean(0)
    poly[-1] = pts[t >= np.percentile(t, 99)].mean(0)
    strokes.append({'px': [list(map(float, p)) for p in poly], 'n': int(len(xx))})

out = {'config': cfg, 'coastPixels': int(len(C)), 'refPoints': int(len(ref)), 'fits': {}}
for name, ps in cfg['projections'].items():
    P = Proj(ps)
    M, dk, cres = run(P, ctrl)
    loo = []
    for k in range(len(ctrl)):
        rest = ctrl[:k] + ctrl[k + 1:]
        if len(rest) < 2:
            break
        Mk, _, _ = run(P, rest)
        q = apply(Mk, np.array([ctrl[k]['px']], float))[0]
        loo.append(float(np.hypot(*(q - np.array(P(*ctrl[k]['lonlat']))))) / 1000)
    kmpx = float(np.sqrt(abs(np.linalg.det(M[:2]))) / 1000)
    fs = {'M': M.tolist(), 'kmPerPx': kmpx, 'scale': kmpx * 1000 / (0.0254 / 300),
          'coastKm': {'median': float(np.median(dk) / 1000), 'p90': float(np.percentile(dk, 90) / 1000), 'max': float(dk.max() / 1000),
                      'rms': float(np.sqrt(np.mean(dk ** 2)) / 1000)},
          'controlsKm': {c['name']: float(v / 1000) for c, v in zip(ctrl, cres)},
          'leaveOneOutKm': {c['name']: v for c, v in zip(ctrl, loo)},
          'strokes': [{'n': st['n'], 'px': st['px'], 'lonlat': [[round(float(a), 4), round(float(b_), 4)] for a, b_ in px2ll(P, M, st['px'])]} for st in strokes]}
    fs['points'] = {k: [round(float(v), 4) for v in px2ll(P, M, [xy])[0]] for k, xy in cfg.get('points', {}).items()}
    out['fits'][name] = fs
    print(name, 'coast km med %.2f p90 %.2f rms %.2f' % (fs['coastKm']['median'], fs['coastKm']['p90'], fs['coastKm']['rms']), 'scale 1:%.0f' % fs['scale'],
          'ctrl', {k: round(v, 1) for k, v in fs['controlsKm'].items()}, 'loo', {k: round(v, 1) for k, v in fs['leaveOneOutKm'].items()}, fs['points'])
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)
