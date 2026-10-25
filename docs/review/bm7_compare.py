"""Compare two bm7_read.py outputs section by section (BM-7 cross-check).

Usage: python docs/review/bm7_compare.py PRIMARY.json CHECK.json
Prints, per section, the distance (km) from the primary reading to the check reading and back
(median / P90 / max over points every 0.2 km), and the end-point offsets.
"""
import json, sys
import numpy as np
from scipy.spatial import cKDTree

a = json.load(open(sys.argv[1]))['sections']
b = json.load(open(sys.argv[2]))['sections']


def km(ll, lat0):
    ll = np.asarray(ll, float)
    return np.c_[ll[:, 0] * 111.32 * np.cos(np.radians(lat0)), ll[:, 1] * 110.57]


def densify(xy, step):
    pts = [xy[0]]
    for p, q in zip(xy[:-1], xy[1:]):
        k = max(int(np.ceil(np.hypot(*(q - p)) / step)), 1)
        pts.extend(p + (q - p) * t for t in np.linspace(0, 1, k + 1)[1:])
    return np.array(pts)


def st(d):
    return {'median': round(float(np.median(d)), 2), 'p90': round(float(np.percentile(d, 90)), 2), 'max': round(float(d.max()), 2)}


res = {}
for k in a:
    lat0 = float(np.mean(np.asarray(a[k]['lonlat'])[:, 1]))
    A = densify(km(a[k]['lonlat'], lat0), 0.2)
    B = densify(km(b[k]['lonlat'], lat0), 0.2)
    ab = cKDTree(densify(B, 0.05)).query(A)[0]
    ba = cKDTree(densify(A, 0.05)).query(B)[0]
    res[k] = {'primaryToCheckKm': st(ab), 'checkToPrimaryKm': st(ba),
              'endKm': [round(float(np.hypot(*(A[0] - B[0]))), 2), round(float(np.hypot(*(A[-1] - B[-1]))), 2)]}
    print(k, res[k])
print(json.dumps(res, ensure_ascii=False))
