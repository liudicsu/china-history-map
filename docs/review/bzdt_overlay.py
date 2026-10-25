"""python docs/review/bzdt_overlay.py OUT.json FIT IMAGE_OUT [x0,y0,x1,y1]: draw the fitted NE coast (red), controls (green), strokes and optional drawLL lines (OUT.json key "drawLL": [{lonlat, color}]) on the raster."""
import json, sys, os
import numpy as np
from PIL import Image, ImageDraw
from pyproj import Proj
Image.MAX_IMAGE_PIXELS = None
out = json.load(open(sys.argv[1])); fitname = sys.argv[2]; cfg = out['config']
P = Proj(cfg['projections'][fitname]); fit = out['fits'][fitname]
M = np.array(fit['M'])
inv_lin = np.linalg.inv(M[:2])
def ll2px(ll):
    x, y = P(np.asarray(ll)[:, 0], np.asarray(ll)[:, 1])
    return (np.c_[x, y] - M[2]) @ inv_lin
crop = list(map(int, sys.argv[4].split(','))) if len(sys.argv) > 4 else cfg['crop']
im = Image.open(cfg['image']).convert('RGB').crop(crop); d = ImageDraw.Draw(im)
NE = os.environ.get('NE_DIR', 'data-raw/naturalearth/v5.1.1/')
gj = json.load(open(os.path.join(NE, 'ne_10m_coastline.geojson')))
for f in gj['features']:
    g = f['geometry']; lines = [g['coordinates']] if g['type'] == 'LineString' else g['coordinates']
    for line in lines:
        a = np.array(line)
        if a[:, 0].max() < 100 or a[:, 0].min() > 130 or a[:, 1].max() < 0 or a[:, 1].min() > 30: continue
        q = ll2px(a) - crop[:2]
        d.line([tuple(p) for p in q], fill=(255, 0, 0), width=2)
for c in cfg.get('controls', []):
    q = ll2px([c['lonlat']])[0] - crop[:2]; p = np.array(c['px']) - crop[:2]
    d.ellipse([q[0]-6, q[1]-6, q[0]+6, q[1]+6], outline=(0, 160, 0), width=3); d.line([tuple(p), tuple(q)], fill=(0, 160, 0), width=2)
for extra in out.get('drawLL', []):
    q = ll2px(extra['lonlat']) - crop[:2]
    d.line([tuple(p) for p in q], fill=tuple(extra.get('color', [0, 200, 0])), width=3)
im.save(sys.argv[3])
