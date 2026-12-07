import { describe, expect, it } from 'vitest';
import { checkStyleSources } from '../../src/map/style-sources';
import { formatElevationLabel, roundElevationM } from '../../src/map/terrain/elevation';
import { measureFirstFrameMs, shouldDisable3dTerrain } from '../../src/map/terrain/capabilities';
import {
  DEM_MAX_ZOOM,
  awsDemSource,
  localCnDemSource,
  localMvpDemSource,
  mapterhornDemSource,
} from '../../src/map/terrain/sources';
import type { StyleSpecification } from 'maplibre-gl';

describe('terrain @m4 4.1', () => {
  it('rounds elevation to 20 m and labels 示意', () => {
    expect(roundElevationM(373)).toBe(380);
    expect(roundElevationM(365)).toBe(360);
    expect(formatElevationLabel(373)).toBe('380 m（示意）');
  });

  it('downgrades 3D on weak devices / save-data / slow first frame', () => {
    expect(shouldDisable3dTerrain({ hardwareConcurrency: 4 }).disable3d).toBe(true);
    expect(shouldDisable3dTerrain({ saveData: true }).disable3d).toBe(true);
    expect(shouldDisable3dTerrain({ firstFrameMs: 51 }).disable3d).toBe(true);
    expect(shouldDisable3dTerrain({ hardwareConcurrency: 8, firstFrameMs: 10 }).disable3d).toBe(
      false,
    );
  });

  it('exposes rAF-based first-frame measurement (not idle wall time)', async () => {
    expect(typeof measureFirstFrameMs).toBe('function');
    const stamps: number[] = [];
    const fakeRaf = (cb: FrameRequestCallback): number => {
      const t = (stamps[stamps.length - 1] ?? 0) + 16;
      stamps.push(t);
      cb(t);
      return stamps.length;
    };
    const previous = globalThis.requestAnimationFrame;
    globalThis.requestAnimationFrame = fakeRaf as typeof requestAnimationFrame;
    try {
      const ms = await measureFirstFrameMs();
      expect(ms).toBe(16);
      expect(shouldDisable3dTerrain({ hardwareConcurrency: 8, firstFrameMs: ms }).disable3d).toBe(
        false,
      );
    } finally {
      globalThis.requestAnimationFrame = previous;
    }
  });

  it('keeps every raster-dem maxzoom ≤ 10 and allowlisted', () => {
    expect(DEM_MAX_ZOOM).toBe(10);
    const style = {
      version: 8,
      sources: {
        a: mapterhornDemSource(),
        b: awsDemSource(),
        c: localCnDemSource('http://localhost:4173', '/china-history-map/'),
        d: localMvpDemSource('http://localhost:4173', '/china-history-map/'),
      },
      layers: [],
    } as StyleSpecification;
    for (const source of Object.values(style.sources)) {
      const maxzoom = (source as { maxzoom?: number }).maxzoom;
      expect(maxzoom === undefined || maxzoom <= 10).toBe(true);
    }
    const errors = checkStyleSources(style, 'http://localhost:4173');
    expect(errors).toEqual([]);
  });
});
