import { describe, expect, it } from 'vitest';
import { decodeTerrariumRgb, lngLatToTilePixel } from '../../src/workers/terrarium-decode';
import {
  buildRoundedSeries,
  densifyLine,
  formatProfileParam,
  parseProfileParam,
} from '../../src/map/profile';
import { formatElevationLabel, roundElevationM } from '../../src/map/terrain/elevation';

describe('ElevationProfile @m4 4.2', () => {
  it('terrarium formula matches DESIGN §10', () => {
    // elev = R*256 + G + B/256 − 32768
    expect(decodeTerrariumRgb(128, 0, 0)).toBe(0);
    expect(decodeTerrariumRgb(129, 0, 0)).toBe(256);
    expect(decodeTerrariumRgb(127, 232, 0)).toBeCloseTo(-24, 5);
  });

  it('rounds every profile reading to 20 m and labels 示意', () => {
    const line = densifyLine(
      [
        { lng: 110.24, lat: 34.61 },
        { lng: 110.26, lat: 34.5 },
      ],
      500,
    );
    // Synthetic raw elevations (not surveyed 实测) — fixture only.
    const raw = line.map((_, i) => 373 + i * 17);
    const series = buildRoundedSeries(line, raw, [{ at: 0.5, text: '关口' }]);
    expect(series.samples.length).toBeGreaterThan(1);
    for (const sample of series.samples) {
      expect(sample.elevationM % 20).toBe(0);
      expect(sample.label).toContain('示意');
      expect(sample.label).toBe(formatElevationLabel(sample.elevationM));
    }
    expect(series.annotations[0]?.text).toBe('关口');
  });

  it('persists and restores profile vertices via URL without touching other params', () => {
    const points = [
      { lng: 105.52, lat: 32.2 },
      { lng: 105.58, lat: 32.15 },
    ];
    const encoded = formatProfileParam(points);
    const search = `?t=1127&terrain=1&profile=${encodeURIComponent(encoded)}`;
    const parsed = parseProfileParam(search);
    expect(parsed).toEqual([
      { lng: 105.52, lat: 32.2 },
      { lng: 105.58, lat: 32.15 },
    ]);
    expect(new URLSearchParams(search).get('t')).toBe('1127');
    expect(new URLSearchParams(search).get('terrain')).toBe('1');
  });

  it('tile pixel helper stays inside tile bounds', () => {
    const p = lngLatToTilePixel(116.4, 39.9, 10, 512);
    expect(p.pixelX).toBeGreaterThanOrEqual(0);
    expect(p.pixelX).toBeLessThan(512);
    expect(p.pixelY).toBeGreaterThanOrEqual(0);
    expect(p.pixelY).toBeLessThan(512);
  });

  it('roundElevationM quantum is 20', () => {
    expect(roundElevationM(365)).toBe(360);
    expect(roundElevationM(370)).toBe(380); // Math.round half-up
    expect(roundElevationM(375)).toBe(380);
  });
});
