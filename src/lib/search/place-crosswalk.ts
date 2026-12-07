/**
 * M2 2.9 — sourced placeId → geoBoundaries ADM2 shapeId from committed place-crosswalk.csv.
 * Empty adm2ShapeId rows stay unmatched (no invented fills).
 */
import crosswalkCsv from '../../../data-src/place-crosswalk.csv?raw';

export type PlaceCrosswalkRow = {
  placeId: string;
  gbCode: string;
  name: string;
  adm2ShapeId: string;
  adm2ShapeName: string;
};

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      continue;
    }
    if (ch === ',') {
      out.push(cur);
      cur = '';
      continue;
    }
    cur += ch;
  }
  out.push(cur);
  return out;
}

/** Parse crosswalk CSV text into placeId → nonempty ADM2 link only. */
export function parsePlaceCrosswalk(csvText: string): Map<string, PlaceCrosswalkRow> {
  const map = new Map<string, PlaceCrosswalkRow>();
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return map;
  const header = parseCsvLine(lines[0]!);
  const idx = (name: string) => header.indexOf(name);
  const iPlace = idx('placeId');
  const iGb = idx('gbCode');
  const iName = idx('name');
  const iShape = idx('adm2ShapeId');
  const iShapeName = idx('adm2ShapeName');
  if (iPlace < 0 || iShape < 0) return map;
  for (let r = 1; r < lines.length; r += 1) {
    const cols = parseCsvLine(lines[r]!);
    const placeId = cols[iPlace]?.trim() ?? '';
    const shapeId = cols[iShape]?.trim() ?? '';
    if (!placeId || !shapeId) continue;
    map.set(placeId, {
      placeId,
      gbCode: cols[iGb]?.trim() ?? '',
      name: cols[iName]?.trim() ?? '',
      adm2ShapeId: shapeId,
      adm2ShapeName: cols[iShapeName]?.trim() ?? '',
    });
  }
  return map;
}

let cached: Map<string, PlaceCrosswalkRow> | null = null;

export function placeCrosswalkByPlaceId(): Map<string, PlaceCrosswalkRow> {
  if (!cached) cached = parsePlaceCrosswalk(crosswalkCsv);
  return cached;
}

export function shapeIdForPlace(placeId: string | null | undefined): string | null {
  if (!placeId) return null;
  return placeCrosswalkByPlaceId().get(placeId)?.adm2ShapeId ?? null;
}
