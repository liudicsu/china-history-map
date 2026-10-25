"""Read dash 1-9 endpoints from two bzdt_georef.py outputs (BM-3a).

Usage: python docs/review/dash9_read.py OUT_GS2023-2767.json OUT_GS2020-4628.json [FIT]

FIT defaults to lcc5-20. For each Natural Earth dash (only used to tell the
nine strokes apart and to orient them like NE: N->S, dash 9 E->W) picks the
nearest stroke, prints the GS(2023)2767 endpoints (3 decimals), the distance
of each end to the GS(2020)4628 reading, the largest endpoint shift across the
other well-fitting projections (aea5-20, aea10-25, lcc10-25) and the length.
"""
import json, sys
import numpy as np
from pyproj import Geod

G = Geod(ellps='WGS84')
km = lambda a, b: G.inv(a[0], a[1], b[0], b[1])[2] / 1000
NE = [[[121.838, 21.725], [121.082, 20.878]], [[119.834, 18.814], [119.391, 17.775]],
      [[109.316, 16.587], [109.869, 15.576]], [[119.025, 15.898], [119.011, 14.751]],
      [[110.397, 12.624], [110.087, 11.504]], [[119.040, 12.362], [118.589, 11.285]],
      [[116.510, 8.118], [115.678, 7.279]], [[108.432, 7.367], [108.390, 6.186]],
      [[112.699, 3.669], [111.544, 3.402]]]
A = json.load(open(sys.argv[1]))['fits']
B = json.load(open(sys.argv[2]))['fits']
FIT = sys.argv[3] if len(sys.argv) > 3 else 'lcc5-20'


def strokes(fits, p):
    return [np.array(s['lonlat']) for s in fits[p]['strokes'] if s['n'] < 1000]  # >1000 px: land border


def pick(strs, ne):
    nm = np.mean(ne, 0)
    s = min(strs, key=lambda q: km(q.mean(0), nm))
    a, b = s[0], s[-1]
    if km(a, ne[0]) + km(b, ne[1]) > km(b, ne[0]) + km(a, ne[1]):
        a, b = b, a
    return a, b


rows = []
for i, ne in enumerate(NE, 1):
    a, b = pick(strokes(A, FIT), ne)
    c, d = pick(strokes(B, FIT), ne)
    alt = [pick(strokes(A, p), ne) for p in ('aea5-20', 'aea10-25', 'lcc10-25') if p in A and p != FIT]
    spread = max(max(km(a, x), km(b, y)) for x, y in alt) if alt else 0.0
    rows.append({'seq': i, 'coords': [[round(float(v), 3) for v in a], [round(float(v), 3) for v in b]],
                 'endsVs4628Km': [round(km(a, c), 1), round(km(b, d), 1)], 'projSpreadKm': round(spread, 1),
                 'lengthKm': round(km(a, b), 1), 'midVsNEKm': round(km((a + b) / 2, np.mean(ne, 0)), 1)})
for r in rows:
    print(json.dumps(r, ensure_ascii=False))
