"""Emit data-src/basemap/border-geometry.geojson from a bm7_read.py reading (BM-7).

Usage (repo root):
  python docs/review/bm7_emit.py READING.json BASE_BORDER.geojson META.json OUT.geojson

READING.json      bm7_read.py output for GS(2023)2767号 (primary reading).
BASE_BORDER       border.geojson built from main 96d394a (the line being replaced).
META.json         docs/review/bm7-meta.json (province, tracedFrom text, review path ...).

Crossings of the new line and the replaced chain are inserted into both as shared vertices.
Each output feature is a LineString: the traced line with its two end points replaced by the
exact base-border vertices it was snapped to (so the new line joins the untouched border), and
properties.replaces = the base-border vertex chain between those two vertices (from -> to).
The build replaces the area between `replaces` and the new line (symmetric difference).
"""
import json, sys
import numpy as np

reading, base_path, meta_path, out_path = sys.argv[1:5]
rd = json.load(open(reading))
base = json.load(open(base_path))
meta = json.load(open(meta_path))


def runs(adm0):
    return [f['geometry']['coordinates'] for f in base['features']
            if f['properties'].get('adm0_a3') == adm0 and f['geometry']['type'] == 'LineString']


def chain(adm0, a, b):
    # Base border features are split per line type; join consecutive ones sharing an end point.
    lines = runs(adm0)
    best = None
    for li, line in enumerate(lines):
        for vi, p in enumerate(line):
            for key, q in (('a', a), ('b', b)):
                if p[0] == q[0] and p[1] == q[1]:
                    best = best or {}
                    best[key] = (li, vi)
    if not best or 'a' not in best or 'b' not in best or best['a'][0] != best['b'][0]:
        raise SystemExit(f'{adm0}: {a} / {b} are not vertices of one base border line')
    li, (ia, ib) = best['a'][0], (best['a'][1], best['b'][1])
    line = lines[li]
    seg = line[ia:ib + 1] if ia < ib else line[ib:ia + 1][::-1]
    return [[float(x), float(y)] for x, y in seg]


def node(line, old):
    """Insert every proper crossing of line and old (rounded to 1e-7 deg) into both lists,
    so the ring line + reversed(old) self-intersects only at shared vertices (BM-7 build)."""
    def cross(p, q, r, s_):
        d = (q[0] - p[0]) * (s_[1] - r[1]) - (q[1] - p[1]) * (s_[0] - r[0])
        if d == 0:
            return None
        t = ((r[0] - p[0]) * (s_[1] - r[1]) - (r[1] - p[1]) * (s_[0] - r[0])) / d
        u = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / d
        if 1e-9 < t < 1 - 1e-9 and 1e-9 < u < 1 - 1e-9:
            return t, u, [round(p[0] + t * (q[0] - p[0]), 7), round(p[1] + t * (q[1] - p[1]), 7)]
        return None
    ins_l, ins_o = {}, {}
    for i in range(len(line) - 1):
        for j in range(len(old) - 1):
            c = cross(line[i], line[i + 1], old[j], old[j + 1])
            if c:
                ins_l.setdefault(i, []).append((c[0], c[2]))
                ins_o.setdefault(j, []).append((c[1], c[2]))
    def apply(pts, ins):
        out = []
        for i, p in enumerate(pts):
            out.append(p)
            for _, x in sorted(ins.get(i, [])):
                out.append(x)
        return out
    return apply(line, ins_l), apply(old, ins_o), sum(len(v) for v in ins_l.values())


features = []
for sid, sec in rd['sections'].items():
    m = meta['sections'][sid]
    a, b = sec['refFrom'], sec['refTo']
    line = [list(map(float, p)) for p in sec['lonlat']]
    line[0], line[-1] = [float(a[0]), float(a[1])], [float(b[0]), float(b[1])]
    # drop consecutive duplicates after the end-point swap
    line = [p for i, p in enumerate(line) if i == 0 or p != line[i - 1]]
    replaces = chain(sec['adm0_a3'], a, b)
    line, replaces, ncross = node(line, replaces)
    px = sec['px']
    features.append({
        'type': 'Feature',
        'properties': {
            'id': sid,
            'adm0_a3': sec['adm0_a3'],
            'province': m['province'],
            'source': meta['source'],
            'tracedFrom': f"{meta['tracedFrom']} 像素 ({px[0][0]:g}, {px[0][1]:g})–({px[-1][0]:g}, {px[-1][1]:g})，"
                          f"{meta['fitNote']}",
            'crossCheck': meta['crossCheck'],
            'reviewed': True,
            'review': meta['review'],
            'checkedOn': meta['checkedOn'],
            'replaces': replaces,
        },
        'geometry': {'type': 'LineString', 'coordinates': line},
    })

fc = {'type': 'FeatureCollection', 'features': features}
with open(out_path, 'w') as fh:
    fh.write('{"type":"FeatureCollection","features":[\n')
    fh.write(',\n'.join(json.dumps(f, ensure_ascii=False, separators=(',', ':')) for f in features))
    fh.write('\n]}\n')
for f in features:
    print(f['properties']['id'], 'line', len(f['geometry']['coordinates']), 'replaces', len(f['properties']['replaces']))
