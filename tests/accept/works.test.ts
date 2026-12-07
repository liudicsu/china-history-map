/**
 * M3 3.2 acceptance — canal Work frames with status intervals (TASKS 3.2).
 * Reads data-src/works/*.geojson directly (no product build required).
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { GRAND_CANAL_PIN, GRAND_CANAL_FROZEN_FILE, OSM_FROZEN_DIR } from '../../scripts/fetch/osm';

const WORKS_DIR = join(process.cwd(), 'data-src/works');
const STATUS_STATES = new Set([
  'open',
  'silted',
  'seasonal',
  'blocked-by-yellow-river',
  'abandoned',
]);
const REQUIRED_IDS = [
  'work:bian-he',
  'work:huimin-he',
  'work:guangji-he',
  'work:jinshui-he',
  'work:jiangnan-canal',
  'work:huainan-canal',
  'work:zhen-yang-chu-si-locks',
] as const;

type StatusRow = { from: number; to: number; state: string };

type WorkProps = {
  id: string;
  type: string;
  name: string;
  kind: string;
  aiGenerated: boolean;
  confidence: string;
  method?: string;
  events: unknown[];
  status: StatusRow[];
  sources: Array<{ id?: string; license?: string; tracedFrom?: string }>;
  validFrom?: number;
  validTo?: number;
};

type Feat = {
  type: string;
  properties: WorkProps;
  geometry: { type: string; coordinates: unknown };
};

function loadWorkFeatures(): Feat[] {
  const files = readdirSync(WORKS_DIR).filter((f) => f.endsWith('.geojson'));
  const out: Feat[] = [];
  for (const file of files) {
    const doc = JSON.parse(readFileSync(join(WORKS_DIR, file), 'utf8')) as {
      features?: Feat[];
    };
    for (const f of doc.features ?? []) out.push(f);
  }
  return out;
}

function statusAt(f: Feat, t: number): string | undefined {
  for (const row of f.properties.status) {
    if (row.from <= t && t < row.to) return row.state;
  }
  return undefined;
}

function walkCoords(coords: unknown, visit: (lng: number, lat: number) => void): void {
  if (!Array.isArray(coords)) return;
  if (coords.length >= 2 && typeof coords[0] === 'number' && typeof coords[1] === 'number') {
    visit(coords[0], coords[1]);
    return;
  }
  for (const child of coords) walkCoords(child, visit);
}

describe('M3 3.2 canal Work status intervals', () => {
  const features = loadWorkFeatures();

  it('@m3 works are Work-shaped and scanned from data-src/works', () => {
    expect(features.length).toBeGreaterThanOrEqual(7);
    const ids = new Set(features.map((f) => f.properties.id));
    for (const id of REQUIRED_IDS) expect(ids.has(id), id).toBe(true);

    for (const f of features) {
      const p = f.properties;
      expect(p.type).toBe('work');
      expect(p.aiGenerated).toBe(true);
      expect(['canal', 'irrigation', 'weir', 'seawall', 'plank-road', 'dike', 'hub']).toContain(
        p.kind,
      );
      expect(Array.isArray(p.events)).toBe(true);
      expect(p.status.length).toBeGreaterThanOrEqual(1);
      expect(p.sources.length).toBeGreaterThanOrEqual(1);
      for (const row of p.status) {
        expect(row.from).toBeLessThan(row.to);
        expect(STATUS_STATES.has(row.state), `${p.id} ${row.state}`).toBe(true);
      }
      for (const s of p.sources) {
        expect(s.tracedFrom, `${p.id} tracedFrom=osm`).not.toBe('osm');
      }
    }
  });

  it('@m3 work geometries have no lng=0 ghost vertices', () => {
    for (const f of features) {
      walkCoords(f.geometry.coordinates, (lng, lat) => {
        expect(lng, `${f.properties.id} lng`).not.toBe(0);
        expect(Number.isFinite(lng)).toBe(true);
        expect(Number.isFinite(lat)).toBe(true);
      });
    }
  });

  it('@m3 status intervals stay inside EntityBase [validFrom, validTo)', () => {
    for (const f of features) {
      const p = f.properties;
      if (typeof p.validFrom !== 'number' || typeof p.validTo !== 'number') continue;
      expect(p.validFrom).toBeLessThan(p.validTo);
      for (const row of p.status) {
        expect(row.from, `${p.id} status.from ${row.from}`).toBeGreaterThanOrEqual(p.validFrom);
        expect(row.to, `${p.id} status.to ${row.to}`).toBeLessThanOrEqual(p.validTo);
      }
    }
  });

  it('@m3 bian-he and the three Kaifeng canals are open at t=1100 and abandoned at t=1129', () => {
    const ids = ['work:bian-he', 'work:huimin-he', 'work:guangji-he', 'work:jinshui-he'] as const;
    for (const id of ids) {
      const feat = features.find((f) => f.properties.id === id);
      expect(feat, id).toBeTruthy();
      expect(statusAt(feat!, 1100), `${id} @1100`).toBe('open');
      expect(statusAt(feat!, 1129), `${id} @1129`).toBe('abandoned');
    }
  });

  it('@m3 huimin-he is 开封—扶沟—淮宁府/陈州治—商水 and does not detour via 太康', () => {
    const feat = features.find((f) => f.properties.id === 'work:huimin-he');
    expect(feat).toBeTruthy();
    expect(feat!.geometry.type).toBe('LineString');
    const coords = feat!.geometry.coordinates as number[][];
    const pts = coords.map((c) => `${c[0]},${c[1]}`);
    expect(pts).toEqual([
      '114.34333,34.78548', // 开封县 hvd_44323
      '114.38127,34.06008', // 扶沟县 hvd_82060
      '114.88245,33.73398', // 淮宁府 hvd_115383 = 陈州治
      '114.59573,33.53788', // 商水县 hvd_82012
    ]);
    expect(pts.includes('114.85638,34.06387')).toBe(false); // 太康 hvd_82055
  });

  it('@m3 jiangnan + huainan canals remain open across N/S Song sample years', () => {
    const jiangnan = features.find((f) => f.properties.id === 'work:jiangnan-canal');
    const huainan = features.find((f) => f.properties.id === 'work:huainan-canal');
    expect(statusAt(jiangnan!, 1100)).toBe('open');
    expect(statusAt(jiangnan!, 1200)).toBe('open');
    expect(statusAt(huainan!, 1100)).toBe('open');
    expect(statusAt(huainan!, 1200)).toBe('open');
  });

  it('@m3 frozen OSM relation 1112801 modern reference is present (ODbL; not a Work)', () => {
    const frozen = join(process.cwd(), OSM_FROZEN_DIR, GRAND_CANAL_FROZEN_FILE);
    expect(existsSync(frozen)).toBe(true);
    const bytes = readFileSync(frozen);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(GRAND_CANAL_PIN.geojsonSha256);
    const doc = JSON.parse(bytes.toString('utf8')) as {
      features: unknown[];
      properties?: { license?: string; relation?: number };
    };
    expect(doc.properties?.relation).toBe(1112801);
    expect(doc.properties?.license).toBe('ODbL-1.0');
    expect(doc.features.length).toBe(GRAND_CANAL_PIN.wayCount);
    // Frozen reference must not register as Work entities.
    for (const feat of doc.features as Array<{ properties?: { type?: string; id?: string } }>) {
      expect(feat.properties?.type).not.toBe('work');
    }
  });
});
