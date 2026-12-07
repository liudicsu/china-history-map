import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  GWA_BUFFER_KM,
  buildJinJiehaoOsmBundle,
  formatWallOsmMapCsv,
  jinGwaPoints,
  matchesJinGwaBuffer,
  parseGwaCsv,
  regionSlug,
  wallIdForRegion,
} from '../../scripts/lib/walls';

const ROOT = join(import.meta.dirname, '../..');

describe('walls / jin-jiehao @m4', () => {
  it('parses GWA and filters Jin points', () => {
    const csv = readFileSync(
      join(ROOT, 'data-src/fetch-frozen/greatwallarchive/great-wall-heritage-sites.csv'),
      'utf8',
    );
    const all = parseGwaCsv(csv);
    const jin = jinGwaPoints(all);
    expect(all.length).toBeGreaterThan(1000);
    expect(jin.length).toBe(457);
    expect(jin.every((p) => p.dynasty === 'Jin')).toBe(true);
  });

  it('matches a line within 2 km of a Jin point and rejects a far line', () => {
    const jin = [{ lat: 42.0, lng: 116.0, dynasty: 'Jin', code: 'x' }];
    const near = {
      type: 'LineString' as const,
      coordinates: [
        [116.001, 42.001],
        [116.01, 42.01],
      ],
    };
    const far = {
      type: 'LineString' as const,
      coordinates: [
        [100.0, 30.0],
        [100.1, 30.1],
      ],
    };
    expect(matchesJinGwaBuffer(near, jin, GWA_BUFFER_KM)).toBe(true);
    expect(matchesJinGwaBuffer(far, jin, GWA_BUFFER_KM)).toBe(false);
  });

  it('uses context not against; region ids are stable', () => {
    expect(wallIdForRegion(regionSlug(112))).toBe('wall:jin-jiehao-west');
    expect(wallIdForRegion(regionSlug(117))).toBe('wall:jin-jiehao-central');
    expect(wallIdForRegion(regionSlug(121))).toBe('wall:jin-jiehao-east');
  });

  it('buildJinJiehaoOsmBundle tags dynastyGuess reviewed=false', () => {
    const frozen = {
      features: [
        {
          type: 'Feature' as const,
          properties: { osmId: 42, name: '长城' },
          geometry: {
            type: 'LineString' as const,
            coordinates: [
              [116.0, 42.0],
              [116.05, 42.05],
            ],
          },
        },
        {
          type: 'Feature' as const,
          properties: { osmId: 99, name: 'elsewhere' },
          geometry: {
            type: 'LineString' as const,
            coordinates: [
              [10.0, 10.0],
              [10.1, 10.1],
            ],
          },
        },
      ],
    };
    const gwa = [{ lat: 42.0, lng: 116.0, dynasty: 'Jin', code: 'j1' }];
    const { geojson, mapRows, narrativeSeeds } = buildJinJiehaoOsmBundle(frozen, gwa);
    expect(geojson.features).toHaveLength(1);
    expect(geojson.features[0]?.properties.dynastyGuessReviewed).toBe(false);
    expect(geojson.features[0]?.properties.dynastyGuessMethod).toBe('gwa-buffer-2km');
    expect(mapRows[0]?.dynastyGuessReviewed).toBe(false);
    expect(narrativeSeeds).toHaveLength(1);
    expect(narrativeSeeds[0]?.dynastyGuess?.reviewed).toBe(false);
    expect(narrativeSeeds[0]?.geomRef.pkg).toBe('osm');
    expect(narrativeSeeds[0]?.context).toEqual(['蒙古诸部']);
    expect('against' in narrativeSeeds[0]!).toBe(false);
    const csv = formatWallOsmMapCsv(mapRows);
    expect(csv).toContain('osm_way_id,wall_id,fid');
    expect(csv).toContain('false');
  });
});
