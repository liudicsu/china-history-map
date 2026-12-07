/**
 * M3 3.1 acceptance — Yellow River / lake / coast MVP frames (TASKS water bullets).
 * Reads data-src/water/*.geojson directly (no product build required).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const WATER_DIR = join(process.cwd(), 'data-src/water');

type Waypoint = {
  name: string;
  lng: number;
  lat: number;
  confidence: string;
  source?: { id?: string; license?: string; tracedFrom?: string };
};

type WaterProps = {
  id: string;
  type: string;
  kind: string;
  systemId: string;
  phase: string;
  vf: number;
  vt: number;
  method: string;
  waypoints: Waypoint[];
  sources: Array<{ tracedFrom?: string }>;
  geomRef?: { pkg: string; fid: number };
};

type Feat = {
  type: string;
  properties: WaterProps;
  geometry: { type: string; coordinates: unknown };
};

function loadWaterFeatures(): Feat[] {
  const files = readdirSync(WATER_DIR).filter((f) => f.endsWith('.geojson'));
  const out: Feat[] = [];
  for (const file of files) {
    const doc = JSON.parse(readFileSync(join(WATER_DIR, file), 'utf8')) as {
      features?: Feat[];
    };
    for (const f of doc.features ?? []) out.push(f);
  }
  return out;
}

function activeAt(features: Feat[], systemId: string, t: number): Feat[] {
  return features.filter(
    (f) =>
      f.properties.systemId === systemId &&
      f.properties.type === 'water' &&
      f.properties.vf <= t &&
      t < f.properties.vt,
  );
}

function lineEndLat(f: Feat): number {
  expect(f.geometry.type).toBe('LineString');
  const coords = f.geometry.coordinates as number[][];
  expect(coords.length).toBeGreaterThanOrEqual(2);
  return coords[coords.length - 1]![1]!;
}

describe('M3 3.1 water MVP frames', () => {
  const features = loadWaterFeatures();

  it('@m3 water features are WaterPhase-shaped and scanned from data-src/water', () => {
    expect(features.length).toBeGreaterThanOrEqual(7);
    for (const f of features) {
      const p = f.properties;
      expect(p.type).toBe('water');
      expect(typeof p.id).toBe('string');
      expect(['river', 'lake', 'coast']).toContain(p.kind);
      expect(['waypoints', 'traced-from-raster', 'modern-proxy']).toContain(p.method);
      expect(p.method).not.toBe('hand-drawn');
      expect(p.geomRef?.pkg).toBe('core');
      expect(p.waypoints.length).toBeGreaterThanOrEqual(3);
      for (const s of p.sources) {
        expect(s.tracedFrom, `${p.id} tracedFrom=osm`).not.toBe('osm');
      }
    }
  });

  it('@m3 each river waypoint has a source; no tracedFrom=osm on waypoint sources', () => {
    for (const f of features.filter((x) => x.properties.kind === 'river')) {
      for (const wp of f.properties.waypoints) {
        expect(wp.source, `${f.properties.id} ${wp.name}`).toBeTruthy();
        expect(wp.source?.id).toBeTruthy();
        expect(wp.source?.license).toBeTruthy();
        expect(wp.source?.tracedFrom).not.toBe('osm');
      }
    }
  });

  it('@m3 t=1047 and t=1049 Yellow River feature ids differ', () => {
    const a = activeAt(features, 'yellow-river', 1047);
    const b = activeAt(features, 'yellow-river', 1049);
    expect(a.length).toBeGreaterThanOrEqual(1);
    expect(b.length).toBeGreaterThanOrEqual(1);
    const idsA = new Set(a.map((f) => f.properties.id));
    const idsB = new Set(b.map((f) => f.properties.id));
    expect([...idsA][0]).not.toBe([...idsB][0]);
    expect(idsA.has('water:yellow-river:han-course-907-1048')).toBe(true);
    expect(idsB.has('water:yellow-river:1048-beiliu')).toBe(true);
    expect(idsB.has('water:yellow-river:han-course-907-1048')).toBe(false);
  });

  it('@m3 t=1129 Yellow River nanliu terminus is south of 34.5°N', () => {
    const active = activeAt(features, 'yellow-river', 1129);
    const nanliu = active.find((f) => f.properties.id === 'water:yellow-river:1128-nanliu');
    expect(nanliu, 'expected 1128 nanliu active at t=1129').toBeTruthy();
    expect(lineEndLat(nanliu!)).toBeLessThan(34.5);
  });
});
