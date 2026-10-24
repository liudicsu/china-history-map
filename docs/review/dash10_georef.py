"""BM-3 evidence script (not part of the build; see docs/review/basemap.md §dash10).

Georeference the Taiwan area of a bzdt standard-map JPG against the Natural Earth
10m coastline (trimmed ICP, similarity then affine, in a conic projection), then
read off every dark stroke in the search box (the 10th dash-line is the black line
east of Taiwan) and report its end points in lon/lat.

usage: python dash10_georef.py MAP_RGB.png x0,y0,x1,y1 LON0 OUT.json
env:   NE_DIR (default data-raw/naturalearth/v5.1.1/), PROJ, COAST=pale, TW_BBOX,
       INIT='px,py,lon,lat;px,py,lon,lat', SIM_ITERS, TRIM, CTRL, CTRL_W
deps:  numpy pillow scipy pyproj
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
from pyproj import Proj

Image.MAX_IMAGE_PIXELS = None
NE = os.environ.get('NE_DIR', 'data-raw/naturalearth/v5.1.1/')
img_path, region = sys.argv[1], [int(v) for v in sys.argv[2].split(',')]  # x0,y0,x1,y1 search box (Taiwan + dash)
lon0 = float(sys.argv[3]) if len(sys.argv) > 3 else 110.0
P = Proj(os.environ['PROJ']) if os.environ.get('PROJ') else Proj(proj='lcc', lat_1=25, lat_2=47, lat_0=0, lon_0=lon0, ellps='WGS84')

im = np.asarray(Image.open(img_path).convert('RGB')).astype(int)
X0, Y0, X1, Y1 = region
sub = im[Y0:Y1, X0:X1]
r, g, b = sub[..., 0], sub[..., 1], sub[..., 2]
cyan = ((r < 140) & (g > 170) & (b > 170)) if os.environ.get('COAST') != 'pale' else ((b - r > 40) & (g - r > 25) & (r < 190))
lab, n = ndimage.label(cyan, structure=np.ones((3, 3)))
sizes = ndimage.sum(cyan, lab, range(1, n + 1))
big = np.argsort(sizes)[::-1][:12]
comps = []
for i in big:
    ys, xs = np.nonzero(lab == i + 1)
    comps.append((int(sizes[i]), xs.min() + X0, xs.max() + X0, ys.min() + Y0, ys.max() + Y0))
print('cyan comps (size,x0,x1,y0,y1):', comps[:6])
# Taiwan main island coastline = largest cyan component
ys, xs = np.nonzero(lab == big[0] + 1)
pix = np.c_[xs + X0, ys + Y0].astype(float)
if os.environ.get('TW_BBOX'):  # all coast-coloured pixels inside an explicit Taiwan bbox
    bx0, by0, bx1, by1 = map(int, os.environ['TW_BBOX'].split(','))
    ys, xs = np.nonzero(cyan)
    pix = np.c_[xs + X0, ys + Y0].astype(float)
    pix = pix[(pix[:, 0] >= bx0) & (pix[:, 0] <= bx1) & (pix[:, 1] >= by0) & (pix[:, 1] <= by1)]
print('coast pixels', len(pix))

# reference: NE coastline pieces inside Taiwan main island bbox
cl = json.load(open(NE + 'ne_10m_coastline.geojson'))
ref = []
for f in cl['features']:
    gm = f['geometry']
    lines = [gm['coordinates']] if gm['type'] == 'LineString' else gm['coordinates']
    for line in lines:
        a = np.array(line)
        if a[:, 0].min() > 119.9 and a[:, 0].max() < 122.1 and a[:, 1].min() > 21.8 and a[:, 1].max() < 25.4 and len(a) > 50:
            # densify
            for p, q in zip(a[:-1], a[1:]):
                k = max(1, int(np.hypot(*(q - p)) / 0.005))
                for t in np.linspace(0, 1, k, endpoint=False):
                    ref.append(p + t * (q - p))
ref = np.array(ref)
print('ref pts', len(ref), ref[:, 0].min(), ref[:, 0].max(), ref[:, 1].min(), ref[:, 1].max())
RX, RY = P(ref[:, 0], ref[:, 1])
R = np.c_[RX, RY]

def fit_affine(src, dst):
    A = np.c_[src, np.ones(len(src))]
    M, *_ = np.linalg.lstsq(A, dst, rcond=None)
    return M  # 3x2

def fit_similarity(src, dst):
    # x' = a x + b y + c ; y' = b x - a y + d   (pixel y axis points down)
    n = len(src); A = np.zeros((2 * n, 4)); v = np.zeros(2 * n)
    A[0::2] = np.c_[src[:, 0], src[:, 1], np.ones(n), np.zeros(n)]
    A[1::2] = np.c_[-src[:, 1], src[:, 0], np.zeros(n), np.ones(n)]
    v[0::2] = dst[:, 0]; v[1::2] = dst[:, 1]
    a, b, c, d = np.linalg.lstsq(A, v, rcond=None)[0]
    return np.array([[a, b], [b, -a], [c, d]])

def apply(M, src):
    return np.c_[src, np.ones(len(src))] @ M

# initial: bbox correspondence (north-most pixel <-> north-most ref, south-most <-> south-most, etc.)
init_src = np.array([pix[pix[:, 1].argmin()], pix[pix[:, 1].argmax()], pix[pix[:, 0].argmin()], pix[pix[:, 0].argmax()]])
init_dst = np.array([R[R[:, 1].argmax()], R[R[:, 1].argmin()], R[R[:, 0].argmin()], R[R[:, 0].argmax()]])
M = fit_affine(init_src, init_dst)
if os.environ.get('INIT'):  # two rough tie points -> similarity transform as ICP start (y axis flipped)
    (ax, ay, alon, alat), (bx, by, blon, blat) = [tuple(map(float, c.split(','))) for c in os.environ['INIT'].split(';')]
    A = np.array(P(alon, alat)); B = np.array(P(blon, blat))
    zs = complex(bx - ax, -(by - ay)); zd = complex(*(B - A)); k = zd / zs
    # x' = Re(k*(x - ax - i(y - ay))) + A
    M = np.array([[k.real, k.imag], [k.imag, -k.real], [0, 0]], float)
    M[2] = A - np.array([ax, ay]) @ M[:2]
tree = cKDTree(R)
print('init residual km median %.2f' % (np.median(tree.query(apply(M, pix))[0]) / 1e3))
sp = pix[::3]
# optional island control points: CTRL='px,py,lon,lat;...' (2012 declaration coordinates)
ctrl = [tuple(map(float, c.split(','))) for c in os.environ.get('CTRL', '').split(';') if c]
cs = np.array([c[:2] for c in ctrl]).reshape(-1, 2)
cd = np.array([P(c[2], c[3]) for c in ctrl]).reshape(-1, 2)
W = int(os.environ.get('CTRL_W', '150'))
TRIM = float(os.environ.get('TRIM', '90')); SIM_ITERS = int(os.environ.get('SIM_ITERS', '0'))
for it in range(60 + SIM_ITERS):
    d, idx = tree.query(apply(M, sp))
    keep = d < np.percentile(d, TRIM)
    src = np.r_[sp[keep], np.repeat(cs, W, axis=0)]
    dst = np.r_[R[idx[keep]], np.repeat(cd, W, axis=0)]
    M = fit_similarity(src, dst) if it < SIM_ITERS else fit_affine(src, dst)
for c, xy in zip(ctrl, cd):
    print('ctrl residual km %.2f' % (np.hypot(*(apply(M, [c[:2]])[0] - xy)) / 1e3), c)
d, idx = tree.query(apply(M, pix))
kd = np.sort(d)[: int(len(d) * TRIM / 100)]
print('trimmed(%d%%) residual km: median %.2f p90 %.2f max %.2f' % (TRIM, np.median(kd) / 1e3, np.percentile(kd, 90) / 1e3, kd.max() / 1e3))
print('ICP residual km: median %.2f  p90 %.2f  max %.2f' % (np.median(d) / 1e3, np.percentile(d, 90) / 1e3, d.max() / 1e3))
scale = np.sqrt(abs(np.linalg.det(M[:2]))) 
print('metres per pixel %.1f  -> map scale 1:%.0f (300 dpi)' % (scale, scale / (0.0254 / 300)))

def px2ll(pts):
    xy = apply(M, np.asarray(pts, float))
    lon, lat = P(xy[:, 0], xy[:, 1], inverse=True)
    return np.c_[lon, lat]

def ll2px(ll):
    ll = np.asarray(ll, float)
    x, y = P(ll[:, 0], ll[:, 1])
    Minv = np.linalg.inv(np.r_[M.T, [[0, 0, 1]]])
    return (np.c_[x, y, np.ones(len(x))] @ Minv.T)[:, :2]

# dark (black) line components = dash lines
dark = sub.max(axis=2) < 90
lab2, n2 = ndimage.label(dark, structure=np.ones((3, 3)))
dashes = []
for i, sl in enumerate(ndimage.find_objects(lab2)):
    h = sl[0].stop - sl[0].start; w = sl[1].stop - sl[1].start
    if max(h, w) > 60 and min(h, w) < max(h, w) / 3:
        yy, xx = np.nonzero(lab2[sl] == i + 1)
        pts = np.c_[xx + sl[1].start + X0, yy + sl[0].start + Y0].astype(float)
        # principal axis endpoints of the stroke centre line
        c = pts.mean(0); u = np.linalg.svd(pts - c)[2][0]
        t = (pts - c) @ u
        ends = np.array([c + t.min() * u, c + t.max() * u])
        dashes.append((ends, len(pts)))
out = {'proj': P.srs, 'M': M.tolist(), 'trim': TRIM, 'coastPixels': int(len(pix)), 'residualKmTrimmedMedian': float(np.median(kd) / 1e3), 'residualKmTrimmedP90': float(np.percentile(kd, 90) / 1e3), 'metresPerPixel': float(scale), 'dashes': []}
for ends, npx in dashes:
    ll = px2ll(ends)
    print('dark stroke px', ends.round(1).tolist(), 'n', npx, '-> lonlat', ll.round(4).tolist())
    out['dashes'].append({'px': ends.tolist(), 'lonlat': ll.tolist()})

# validation 1: NE dash closest to Taiwan (121.08-121.84E, 20.88-21.73N)
mi = json.load(open(NE + 'ne_10m_admin_0_boundary_lines_maritime_indicator_chn.geojson'))
for f in mi['features']:
    a = np.array(f['geometry']['coordinates'])
    if a[:, 0].min() > 120.5 and a[:, 1].min() > 20:
        print('NE dash9 ends lonlat', a[[0, -1]].round(4).tolist(), '-> px', ll2px(a[[0, -1]]).round(1).tolist())
        out['ne_dash9'] = a[[0, -1]].tolist()
# validation 2: declared baseline points (2012 Diaoyu declaration)
for name, ll in [('钓鱼岛1 25°44.1′N 123°27.5′E', (123 + 27.5 / 60, 25 + 44.1 / 60)), ('赤尾屿 (decl.)', None)]:
    if ll:
        print(name, '-> px', ll2px([ll]).round(1).tolist())
json.dump(out, open(sys.argv[4] if len(sys.argv) > 4 else '/tmp/georef.json', 'w'), indent=1)
