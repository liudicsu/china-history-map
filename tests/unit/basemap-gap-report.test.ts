import { describe, expect, it } from 'vitest';
import type { Feature, FeatureCollection, Polygon } from 'geojson';
import {
  droppedGapReport,
  formatGapReport,
  formatIslandReport,
  restoredIslandReport,
  type GapReportRow,
} from '../../scripts/build/basemap-gap-report';

function square(x: number, y: number, size: number): Polygon {
  return {
    type: 'Polygon',
    coordinates: [
      [
        [x, y],
        [x + size, y],
        [x + size, y + size],
        [x, y + size],
        [x, y],
      ],
    ],
  };
}

function droppedSquare(
  x: number,
  y: number,
  size: number,
  areaKm2: number,
  reason = 'no-neighbour',
): Feature {
  return {
    type: 'Feature',
    properties: { area_km2: areaKm2, reason },
    geometry: square(x, y, size),
  };
}

function provinceSquare(x: number, y: number, code: string, nameZh: string): Feature {
  return {
    type: 'Feature',
    properties: { code, name_zh: nameZh },
    geometry: square(x, y, 1),
  };
}

function neighbourSquare(x: number, y: number, adm0A3: string, nameZh: string): Feature {
  return {
    type: 'Feature',
    properties: { adm0_a3: adm0A3, name_zh: nameZh },
    geometry: square(x, y, 1),
  };
}

function collection(features: Feature[]): FeatureCollection {
  return { type: 'FeatureCollection', features };
}

function emptyCollection(): FeatureCollection {
  return collection([]);
}

describe('droppedGapReport', () => {
  it('sorts by area and keeps the largest rows', () => {
    const dropped = collection([
      droppedSquare(0, 0, 1, 100.06),
      droppedSquare(5, 0, 3, 300.04),
      droppedSquare(10, 0, 2, 200.05),
    ]);

    const rows = droppedGapReport(
      dropped,
      emptyCollection(),
      emptyCollection(),
      emptyCollection(),
      2,
    );

    expect(rows.map((row) => row.rank)).toEqual([1, 2]);
    expect(rows.map((row) => row.areaKm2)).toEqual([300, 200.1]);
  });

  it('reports a province sharing an edge and zero distance', () => {
    const piece = droppedSquare(0, 0, 1, 100);
    const rows = droppedGapReport(
      collection([piece]),
      collection([provinceSquare(1, 0, 'CN-AA', '甲省')]),
      emptyCollection(),
      emptyCollection(),
    );

    expect(rows[0].touchingProvinces).toEqual(['CN-AA']);
    expect(rows[0].nearestProvince).toEqual({
      code: 'CN-AA',
      name_zh: '甲省',
      distanceKm: 0,
    });
  });

  it('measures the coast distance and flags inland pieces', () => {
    const coast = collection([
      {
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: [
            [0, 0],
            [10, 0],
          ],
        },
      },
    ]);

    const inland = droppedGapReport(
      collection([droppedSquare(2, 1, 1, 100)]),
      emptyCollection(),
      emptyCollection(),
      coast,
    );
    expect(inland[0].coastDistanceKm).toBeGreaterThan(109);
    expect(inland[0].coastDistanceKm).toBeLessThan(113);
    expect(inland[0].inlandSuspect).toBe(true);

    const touching = droppedGapReport(
      collection([droppedSquare(2, 0, 1, 100)]),
      emptyCollection(),
      emptyCollection(),
      coast,
    );
    expect(touching[0].coastDistanceKm).toBe(0);
    expect(touching[0].inlandSuspect).toBe(false);
  });

  it('picks the closer neighbour', () => {
    const rows = droppedGapReport(
      collection([droppedSquare(0, 0, 1, 100)]),
      emptyCollection(),
      collection([neighbourSquare(1.5, 0, 'VNM', '越南'), neighbourSquare(3, 0, 'LAO', '老挝')]),
      emptyCollection(),
    );

    expect(rows[0].nearestNeighbour?.adm0_a3).toBe('VNM');
  });
});

describe('restoredIslandReport', () => {
  it('keeps only whole-island pieces, largest first, and formats them', () => {
    const restored = collection([
      {
        type: 'Feature',
        properties: { area_km2: 12.3, province: 'CN-HI', method: 'ne-admin1', kind: 'island' },
        geometry: square(100, 20, 1),
      },
      {
        type: 'Feature',
        properties: { area_km2: 200, province: 'CN-GD', method: 'adm2-touch', kind: 'touching' },
        geometry: square(0, 0, 1),
      },
      {
        type: 'Feature',
        properties: {
          area_km2: 45.6,
          province: 'CN-TW',
          method: 'baseline-island',
          kind: 'island',
        },
        geometry: square(110, 20, 1),
      },
    ]);

    const rows = restoredIslandReport(restored);
    expect(rows.map((row) => row.province)).toEqual(['CN-TW', 'CN-HI']);
    expect(rows[0].areaKm2).toBe(45.6);

    const markdown = formatIslandReport(rows);
    expect(markdown).toContain('| # | 面积 km² | 质心 (lon, lat) | 省份 | 方法 |');
    expect(markdown).toContain('CN-TW');
    expect(markdown).toContain('baseline-island');
  });
});

describe('formatGapReport', () => {
  it('prints the header and an em dash for missing values', () => {
    const row: GapReportRow = {
      rank: 1,
      areaKm2: 12.3,
      centroid: [100.1234, 20.5678],
      touchingProvinces: [],
      nearestProvince: null,
      nearestNeighbour: null,
      coastDistanceKm: null,
      inlandSuspect: true,
      reason: 'no-neighbour',
    };

    const markdown = formatGapReport([row], { count: 1, areaKm2: 12.3 });

    expect(markdown).toContain(
      '| # | 面积 km² | 质心 (lon, lat) | 接触省份 | 最近省份（km） | 最近邻国（km） | 距海岸线 km | 内陆嫌疑 | 原因 |',
    );
    expect(markdown).toContain('—');
    expect(markdown).toContain('丢弃缝隙碎片 1 个，合计 12.3 km²；前 1 个：');
  });
});
