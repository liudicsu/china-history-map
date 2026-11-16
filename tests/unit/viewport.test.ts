import { describe, expect, it } from 'vitest';
import {
  CHINA_BBOX,
  bboxCoverage,
  shouldShowScsInset,
  viewportBounds,
} from '../../src/map/viewport';

describe('@m1 viewport coverage + 南海诸岛 inset trigger', () => {
  it('shows the inset at z3.5 / 1280x720 centred on the China bbox', () => {
    const view = viewportBounds([105, 35], 3.5, 1280, 720);
    expect(shouldShowScsInset(view)).toBe(true);
  });

  it('shows the inset at z2.8 / 390x664 (iPhone 13 CSS viewport)', () => {
    const view = viewportBounds([105, 35], 2.8, 390, 664);
    expect(shouldShowScsInset(view)).toBe(true);
  });

  it('TR106: a 360px z2.8 viewport is below the 60% threshold even with ample height', () => {
    const view = viewportBounds([105, 35], 2.8, 360, 10000);
    expect(bboxCoverage(view, CHINA_BBOX)).toBeCloseTo(0.5862182885, 9);
    expect(shouldShowScsInset(view)).toBe(false);
  });

  it('TR106: narrowing the reference overview preserves longitude coverage by adjusting zoom', () => {
    const zoom = 2.8 + Math.log2(360 / 390);
    const reference = viewportBounds([105, 35], 2.8, 390, 664);
    const narrow = viewportBounds([105, 35], zoom, 360, 664);
    expect(narrow.east - narrow.west).toBeCloseTo(reference.east - reference.west, 9);
    expect(bboxCoverage(narrow, CHINA_BBOX)).toBeCloseTo(0.6350698126, 9);
    expect(shouldShowScsInset(narrow)).toBe(true);
  });

  it('hides the inset at a regional zoom (Hangzhou z8 / 1280x720) with coverage < 0.01', () => {
    const view = viewportBounds([120.16, 30.27], 8, 1280, 720);
    expect(shouldShowScsInset(view)).toBe(false);
    expect(bboxCoverage(view, CHINA_BBOX)).toBeLessThan(0.01);
  });

  it('returns coverage 1 for a view exactly equal to the China bbox', () => {
    expect(bboxCoverage(CHINA_BBOX, CHINA_BBOX)).toBeCloseTo(1, 12);
  });

  it('returns ~0.5 for a view covering the west half in longitude, below the threshold', () => {
    const view = { west: 73, south: 18, east: 104, north: 54 };
    expect(bboxCoverage(view, CHINA_BBOX)).toBeCloseTo(0.5, 9);
    expect(shouldShowScsInset(view)).toBe(false);
  });

  it('returns 0 for a non-overlapping view', () => {
    const view = { west: 0, south: -60, east: 10, north: -50 };
    expect(bboxCoverage(view, CHINA_BBOX)).toBe(0);
  });

  it('viewportBounds round trip: width in degrees = widthPx*360/(512*2^z)', () => {
    const view = viewportBounds([105, 35], 3.5, 1280, 720);
    expect(view.east - view.west).toBeCloseTo((1280 * 360) / (512 * 2 ** 3.5), 10);
  });

  it('does not wrap longitude at z0 (west -450 / east 450) and clamps poles to ±85.051129', () => {
    const view = viewportBounds([0, 0], 0, 1280, 720);
    expect(view.west).toBeCloseTo(-450, 9);
    expect(view.east).toBeCloseTo(450, 9);
    expect(view.north).toBeCloseTo(85.051129, 6);
    expect(view.south).toBeCloseTo(-85.051129, 6);
  });

  it('clamps to ±85.051129 for a pole-ish centre with a huge viewport height', () => {
    const view = viewportBounds([0, 89], 6, 800, 100000);
    expect(view.north).toBeCloseTo(85.051129, 6);
    expect(view.south).toBeCloseTo(-85.051129, 6);
  });

  it('non-default tileSize: halving 512 -> 256 doubles the degree width at the same zoom', () => {
    const defaultTile = viewportBounds([105, 35], 4, 1280, 720, 512);
    const smallTile = viewportBounds([105, 35], 4, 1280, 720, 256);
    const defaultWidth = defaultTile.east - defaultTile.west;
    const smallWidth = smallTile.east - smallTile.west;
    expect(defaultWidth).toBeCloseTo((1280 * 360) / (512 * 2 ** 4), 10);
    expect(smallWidth).toBeCloseTo((1280 * 360) / (256 * 2 ** 4), 10);
    expect(smallWidth).toBeCloseTo(defaultWidth * 2, 10);
  });

  it('measures coverage as Mercator area: half the height is ~0.440920666, not 0.5', () => {
    const view = { west: 73, south: 18, east: 135, north: 36 };
    const coverage = bboxCoverage(view, CHINA_BBOX);
    expect(coverage).toBeCloseTo(0.440920666, 6);
    expect(coverage).not.toBeCloseTo(0.5, 6);
  });

  it('treats coverage exactly at the threshold as >= (0.6 true, 0.599 false)', () => {
    const lonFraction = (west: number) =>
      (CHINA_BBOX.east - west) / (CHINA_BBOX.east - CHINA_BBOX.west);
    const viewFromLonFraction = (fraction: number) => ({
      west: CHINA_BBOX.west + (1 - fraction) * (CHINA_BBOX.east - CHINA_BBOX.west),
      south: CHINA_BBOX.south,
      east: CHINA_BBOX.east,
      north: CHINA_BBOX.north,
    });
    const atThreshold = viewFromLonFraction(0.6);
    expect(lonFraction(atThreshold.west)).toBeCloseTo(0.6, 12);
    expect(bboxCoverage(atThreshold, CHINA_BBOX)).toBeCloseTo(0.6, 12);
    expect(shouldShowScsInset(atThreshold)).toBe(true);

    const justBelow = viewFromLonFraction(0.599);
    expect(lonFraction(justBelow.west)).toBeCloseTo(0.599, 12);
    expect(shouldShowScsInset(justBelow)).toBe(false);
  });
});
