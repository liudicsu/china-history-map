import { describe, expect, it } from 'vitest';
import {
  EXPECTED_POINT_COUNTS,
  checkBaselines,
  loadBaselines,
  missingBasePoints,
  parseDM,
  type BaselinesFile,
} from '../../scripts/lib/baselines';

function load(): BaselinesFile {
  const { data, issues } = loadBaselines();
  expect(issues).toEqual([]);
  return data as BaselinesFile;
}

const clone = (d: BaselinesFile): BaselinesFile => structuredClone(d);

describe('baselines gate', () => {
  it('@m1 the transcribed table passes and matches the declaration point counts', () => {
    const data = load();
    expect(checkBaselines(data)).toEqual([]);
    const counts = Object.fromEntries(
      data.declarations.flatMap((d) => d.groups.map((g) => [`${d.id}/${g.id}`, g.points.length])),
    );
    expect(counts).toEqual(EXPECTED_POINT_COUNTS);
  });

  it('@m1 parses 度分 notation', () => {
    expect(parseDM('北纬25°44.1′')).toBeCloseTo(25.735, 6);
    expect(parseDM('东经123°27.5′')).toBeCloseTo(123.458333, 6);
    expect(parseDM('北纬25°64.1′')).toBeNull();
  });

  it('@m1 rejects a dropped point', () => {
    const data = clone(load());
    data.declarations[1].groups[0].points.pop();
    data.declarations[1].groups[0].pointCount -= 1;
    expect(checkBaselines(data).some((i) => i.message.includes('原文为 12'))).toBe(true);
  });

  it('@m1 rejects decimal degrees that drift from the original 度分', () => {
    const data = clone(load());
    data.declarations[0].groups[1].points[0].lat += 0.01;
    expect(checkBaselines(data).some((i) => i.path.endsWith('.lat'))).toBe(true);
  });

  it('@m1 rejects coordinates on an unverified feature (Yongxing / Zengmu)', () => {
    const data = clone(load());
    const yongxing = data.features.find((f) => f.id === 'yongxing-dao');
    expect(yongxing?.verified).toBe(false);
    Object.assign(yongxing!, { lat: 16.8, lon: 112.3 });
    expect(checkBaselines(data).some((i) => i.message.includes('未核实，不得填坐标'))).toBe(true);
  });

  it('@m1 rejects coordinates for a pending declaration', () => {
    const data = clone(load());
    const pending = data.declarations.find((d) => d.status === 'pending')!;
    pending.groups = [{ ...data.declarations[1].groups[1] }];
    expect(checkBaselines(data).some((i) => i.message.includes('pending'))).toBe(true);
  });

  it('@m1 island polygons must contain all their base points within 50 m', () => {
    const chiwei = load().declarations[1].groups[1];
    const ring = chiwei.points.map((p) => [p.lon, p.lat] as [number, number]);
    expect(missingBasePoints([ring], chiwei)).toEqual([]);
    const shifted = ring.map(([x, y]) => [x + 0.01, y] as [number, number]);
    expect(missingBasePoints([shifted], chiwei).length).toBeGreaterThan(0);
  });
});
