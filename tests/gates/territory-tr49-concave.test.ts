import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buffer, difference, featureCollection, transformTranslate } from '@turf/turf';
import { describe, expect, it } from 'vitest';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
import {
  checkNorth1111SeamGaps,
  loadSeamConcave,
  NORTH_1111_SEAM_CONCAVE_FILE,
  type SeamConcaveRecord,
  type ValidPiece,
} from '../../scripts/validate/territory';

/**
 * TR-49 宋界外凹角裁定（负责人 2026-11-07）：积石军(fid 122) | 河州(fid 125) 金色国界墨凹角的 2 km 闭运算
 * 误报缝按记录放行；记录只认本轮实测的 polygon、绑定 1111 / fid / piece / CCTS 来源，其余照常 ERROR。
 */
const repo = resolve(__dirname, '../..');
const REC_ID = 'tr49-song-exterior-concave-jishijun-hezhou-1111';
const JISHI = 'piece:northern-song-tan-m0526-jishijun-1111';
const HEZHOU = 'piece:northern-song-tan-m0526-hezhou-1111';
// 子集 = bbox 与 [101.5, 34, 103.5, 36] 相交的面（⊇ 102–103°E / 34.5–35.5°N 块的 0.15° 外扩窗口，结果同全量）
const WIN = [101.5, 34, 103.5, 36] as const;
type Geo = { type: string; coordinates: unknown };
const bboxOf = (g: Geo) => {
  const xs: number[] = [];
  const ys: number[] = [];
  const walk = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === 'number') {
      xs.push(c[0]);
      ys.push(c[1] as number);
    } else if (Array.isArray(c)) c.forEach(walk);
  };
  walk(g.coordinates);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
const near = (): ValidPiece[] =>
  loadTerritoryPieces(repo)
    .items.map((located) => {
      const p = located.value.props as { id: string; regimeId: string; vf: number; vt: number };
      return { id: p.id, regimeId: p.regimeId, vf: p.vf, vt: p.vt, located } as ValidPiece;
    })
    .filter((p) => {
      const g = p.located.value.geometry as Geo | null;
      if (!g) return false;
      const [a, b, c, d] = bboxOf(g);
      return !(a! > WIN[2] || c! < WIN[0] || b! > WIN[3] || d! < WIN[1]);
    });
const records = () => structuredClone(loadSeamConcave(repo)!);
const errors = (xs: { level: string; message: string }[]) =>
  xs.filter((x) => x.level === 'error').map((x) => x.message);
const seamAtV = (ms: string[]) =>
  ms.filter((m) => m.includes('北方 1111 谭图接缝过大') && /102\.3\d\d°E, 35\.4\d\d°N/.test(m));
const recErr = (ms: string[]) => ms.filter((m) => m.includes('宋界外凹角记录（TR-49）'));
const run = (pieces: ValidPiece[], recs: SeamConcaveRecord[] | null) =>
  errors(checkNorth1111SeamGaps(pieces, null, null, recs));

describe('@m1 TR-49 宋界外凹角记录（积石军 | 河州）', () => {
  const pieces = near();

  it('record file: stable id, 1111, fids 122/125, CCTS z12 locator, polygon only (≤ maxKm2 ≤ 10)', () => {
    const fc = JSON.parse(readFileSync(resolve(repo, NORTH_1111_SEAM_CONCAVE_FILE), 'utf8')) as {
      features: { properties: Record<string, unknown>; geometry: Geo }[];
    };
    expect(fc.features).toHaveLength(1);
    const p = fc.features[0]!.properties;
    expect([p.id, p.kind, p.year, p.fids, p.pieceIds]).toEqual([
      REC_ID,
      'song-exterior-concave',
      1111,
      [122, 125],
      [JISHI, HEZHOU],
    ]);
    expect(p.maxKm2).toBeLessThan(8);
    expect(fc.features[0]!.geometry.type).toBe('Polygon');
    expect(String(p.note)).toContain('不声称');
  });

  it('without the record the V-corner is an ERROR (gate unchanged); with it, clean and used', () => {
    expect(seamAtV(run(pieces, null))).toHaveLength(1);
    const ms = run(pieces, records());
    expect(seamAtV(ms)).toEqual([]);
    expect(recErr(ms)).toEqual([]);
  });

  it('negative: adjacent real crack widening the gap beyond the polygon → ERROR + record stale', () => {
    const rec = records();
    const poly = { type: 'Feature', properties: {}, geometry: rec[0]!.geometry } as never;
    const band = buffer(poly, 0.4, { units: 'kilometers' })!;
    const cracked = pieces.map((p) => {
      if (p.id !== JISHI) return p;
      const f = { type: 'Feature', properties: {}, geometry: p.located.value.geometry } as never;
      const g = difference(featureCollection([f, band]))!.geometry;
      return {
        ...p,
        located: { ...p.located, value: { ...p.located.value, geometry: g } },
      } as ValidPiece;
    });
    const ms = run(cracked, rec);
    expect(seamAtV(ms)).toHaveLength(1);
    expect(recErr(ms).join('\n')).toContain(`${REC_ID} 失效`);
  });

  it('negative: area cap below measured / polygon moved / other fid / other year / no source → ERROR', () => {
    const cases: [string, (r: SeamConcaveRecord) => void, RegExp][] = [
      ['cap', (r) => (r.properties.maxKm2 = 7.5), /失效|超过 maxKm2/],
      [
        'moved',
        (r) =>
          (r.geometry = (
            transformTranslate(
              { type: 'Feature', properties: {}, geometry: r.geometry } as never,
              1,
              90,
            ) as { geometry: unknown }
          ).geometry),
        /失效|压在/,
      ],
      ['fid', (r) => (r.properties.fids = [122, 124]), /fid/],
      ['year', (r) => (r.properties.year = 1126), /year/],
      ['source', (r) => (r.properties.sources = []), /locator/],
      [
        'piece',
        (r) => (r.properties.pieceIds = [JISHI, 'piece:northern-song-tan-m0526-xizhou-1111']),
        /失效|不是 1111|fid/,
      ],
      ['oversize', (r) => (r.properties.maxKm2 = 12), /maxKm2/],
      ['slack cap', (r) => (r.properties.maxKm2 = 9), /宽出/],
      [
        'padded polygon',
        (r) => {
          const big = buffer(
            { type: 'Feature', properties: {}, geometry: r.geometry } as never,
            0.03,
            {
              units: 'kilometers',
            },
          ) as { geometry: unknown };
          const faces = pieces
            .filter((p) => p.id === JISHI || p.id === HEZHOU)
            .map(
              (p) =>
                ({ type: 'Feature', properties: {}, geometry: p.located.value.geometry }) as never,
            );
          r.geometry = (
            difference(featureCollection([big as never, ...faces])) as { geometry: unknown }
          ).geometry;
          // 多边形 ≈ 8.106 km²，maxKm2 取 8.11 让面积上限放行，只剩双向绑定（记录在缝外 > 0.05 km²）能拦
          r.properties.maxKm2 = 8.11;
        },
        /失效/,
      ],
    ];
    for (const [name, mutate, re] of cases) {
      const rec = records();
      mutate(rec[0]!);
      const ms = run(pieces, rec);
      expect(seamAtV(ms), name).toHaveLength(1);
      expect(recErr(ms).join('\n'), name).toMatch(re);
    }
  });

  it('negative: record inflated to cover the blank 图斑 (> maxKm2) is rejected; stale record with no gap → ERROR', () => {
    const rec = records();
    rec[0]!.geometry = (
      buffer({ type: 'Feature', properties: {}, geometry: rec[0]!.geometry } as never, 3, {
        units: 'kilometers',
      }) as { geometry: unknown }
    ).geometry;
    const ms = run(pieces, rec);
    expect(seamAtV(ms)).toHaveLength(1);
    expect(recErr(ms).join('\n')).toMatch(/超过 maxKm2|压在/);
    // 无缝处（只给积石军一块面）：记录失效即 ERROR
    const ms2 = run(
      pieces.filter((p) => p.id !== HEZHOU),
      records(),
    );
    expect(recErr(ms2).join('\n')).toMatch(/失效|不是 1111/);
  });
});
