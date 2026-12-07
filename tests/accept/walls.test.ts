import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkWallMixing } from '../../scripts/validate/licenses';
import { loadWallNarratives } from '../../scripts/lib/walls';

const ROOT = join(import.meta.dirname, '../..');

describe('walls accept @m4', () => {
  it('core narratives use context and osm geomRef only for jin-jiehao', () => {
    const { walls, issues } = loadWallNarratives(ROOT);
    expect(issues.filter((i) => i.level === 'error')).toHaveLength(0);
    for (const w of walls) {
      expect(w.type).toBe('wall');
      expect(w).not.toHaveProperty('against');
      if (w.period === 'jin-jiehao') {
        expect(w.geomRef.pkg).toBe('osm');
        expect(w.dynastyGuess?.method).toBe('gwa-buffer-2km');
        expect(w.dynastyGuess?.reviewed).toBe(false);
      }
    }
    expect(checkWallMixing(walls, 'core/walls')).toHaveLength(0);
  });

  it('osm package files exist after build (skip if not built)', () => {
    const geo = join(ROOT, 'public/data/osm/walls-jin-jiehao.geojson');
    const map = join(ROOT, 'public/data/osm/wall_osm_map.csv');
    if (!existsSync(geo)) return;
    const fc = JSON.parse(readFileSync(geo, 'utf8')) as {
      features: { properties: { dynastyGuessReviewed?: boolean } }[];
    };
    expect(fc.features.length).toBeGreaterThan(0);
    expect(fc.features.every((f) => f.properties.dynastyGuessReviewed === false)).toBe(true);
    expect(existsSync(map)).toBe(true);
    const csv = readFileSync(map, 'utf8');
    expect(csv.split('\n')[0]).toContain('osm_way_id');
  });
});
