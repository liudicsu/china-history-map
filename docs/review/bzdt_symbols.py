"""List reef/island symbol clusters (magenta + cyan pixels) in a window; print centroids.
Usage: python docs/review/bzdt_symbols.py IMAGE x0,y0,x1,y1 [OUT.json]
Env SYMCOLOR=2187 (magenta+cyan, GS(2023)2767, default) or 0470 (crimson, GS(2020)4628)."""
import sys, json, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
Image.MAX_IMAGE_PIXELS = None
x0, y0, x1, y1 = map(int, sys.argv[2].split(','))
a = np.asarray(Image.open(sys.argv[1]).convert('RGB').crop((x0, y0, x1, y1))).astype(int)
r, g, b = a[..., 0], a[..., 1], a[..., 2]
if os.environ.get('SYMCOLOR', '2187') == '0470':
    mag = (r > 120) & (g < 110) & (b > 50) & (r - g > 70)
    cy = np.zeros_like(mag)
else:
    mag = (r > 180) & (b > 180) & (g < 120)
    cy = (r < 140) & (g > 170) & (b > 170)
m = ndi.binary_dilation(mag | cy, iterations=4)
lab, n = ndi.label(m)
out = []
for i, sl in enumerate(ndi.find_objects(lab)):
    mm = (lab[sl] == i + 1) & (mag | cy)[sl]
    if mm.sum() < 15: continue
    yy, xx = np.nonzero(mm)
    out.append({'px': [round(float(xx.mean() + sl[1].start + x0), 1), round(float(yy.mean() + sl[0].start + y0), 1)], 'n': int(mm.sum()), 'magenta': int((mag[sl] & (lab[sl] == i + 1)).sum())})
for o in out: print(o)
if len(sys.argv) > 3: json.dump(out, open(sys.argv[3], 'w'))
