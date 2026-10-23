import { describe, expect, it } from 'vitest';
import { DEFAULT_VIEW, parseViewParams } from '../../src/map/url';

describe('@m1 parseViewParams', () => {
  it('parses a fractional zoom and centre', () => {
    expect(parseViewParams('?z=3.5&c=105,35')).toEqual({
      center: [105, 35],
      zoom: 3.5,
    });
  });

  it('parses a regional zoom and centre', () => {
    expect(parseViewParams('?z=8&c=120.16,30.27')).toEqual({
      center: [120.16, 30.27],
      zoom: 8,
    });
  });

  it('falls back to the default view when params are missing', () => {
    expect(parseViewParams('')).toEqual(DEFAULT_VIEW);
  });

  it('falls back to the default zoom for a non-numeric z while keeping a valid centre', () => {
    expect(parseViewParams('?z=abc&c=105,35')).toEqual({
      center: [105, 35],
      zoom: DEFAULT_VIEW.zoom,
    });
  });

  it('falls back to the default centre for an out-of-range lon while keeping a valid zoom', () => {
    expect(parseViewParams('?z=8&c=999,1')).toEqual({
      center: DEFAULT_VIEW.center,
      zoom: 8,
    });
  });

  it('falls back to the default centre for a malformed c', () => {
    expect(parseViewParams('?z=8&c=1')).toEqual({
      center: DEFAULT_VIEW.center,
      zoom: 8,
    });
  });

  it('clamps z to 0..22', () => {
    expect(parseViewParams('?z=99&c=105,35').zoom).toBe(22);
    expect(parseViewParams('?z=-4&c=105,35').zoom).toBe(0);
  });
});
