import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT_DIR } from '../../scripts/lib/io';
import {
  aliveIn,
  loadCapitals,
  loadMissingMarks,
  loadRegimes,
  loadTerritoryPieces,
} from '../../scripts/lib/regimes';
import { validateTerritory } from '../../scripts/validate/territory';

function aliveIds(year: number): Set<string> {
  const { items, issues } = loadRegimes(ROOT_DIR);
  expect(issues).toEqual([]);
  const ids = new Set<string>();
  for (const item of items) {
    const start = item.value.start;
    const end = item.value.end;
    if (typeof start !== 'number' || typeof end !== 'number') continue;
    if (aliveIn(start, end, year) && typeof item.value.id === 'string') {
      ids.add(item.value.id);
    }
  }
  return ids;
}

describe('@m1 territory acceptance', () => {
  it('@m1 疆域层非空，validateTerritory(ROOT_DIR, { strictCoverage: true }) 无 error：907–1368 逐年覆盖以 ERROR 模式通过（PR10）', () => {
    const pieces = loadTerritoryPieces(ROOT_DIR).items.length;
    const marks = loadMissingMarks(ROOT_DIR).items.length;
    expect(pieces + marks).toBeGreaterThan(0);
    expect(
      validateTerritory(ROOT_DIR, { strictCoverage: true }).filter((i) => i.level === 'error'),
    ).toEqual([]);
  });

  it('@m1 920 年成德、义武必须有疆域 piece（CHGIS dissolve，不能只靠 missing）', () => {
    const pieces = loadTerritoryPieces(ROOT_DIR).items;
    for (const regimeId of ['regime:chengde', 'regime:yiwu']) {
      const pieceAlive = pieces.some(({ value }) => {
        const { regimeId: id, vf, vt } = value.props;
        return (
          id === regimeId &&
          typeof vf === 'number' &&
          typeof vt === 'number' &&
          aliveIn(vf, vt, 920)
        );
      });
      expect(pieceAlive).toBe(true);
    }
  });

  it('@m1 关键年 907/955/960 及 978（979 代理）有可 dissolve 的十国/北汉 piece', () => {
    const pieces = loadTerritoryPieces(ROOT_DIR).items;
    const expectAlive = (year: number, regimeIds: string[]) => {
      for (const regimeId of regimeIds) {
        const ok = pieces.some(({ value }) => {
          const { regimeId: id, vf, vt } = value.props;
          return (
            id === regimeId &&
            typeof vf === 'number' &&
            typeof vt === 'number' &&
            aliveIn(vf, vt, year)
          );
        });
        expect({ year, regimeId, ok }).toEqual({ year, regimeId, ok: true });
      }
    };
    expectAlive(907, ['regime:wuyue', 'regime:wu-yang', 'regime:chu-ma']);
    expectAlive(955, [
      'regime:wuyue',
      'regime:southern-han',
      'regime:southern-tang',
      'regime:northern-han',
    ]);
    expectAlive(960, [
      'regime:wuyue',
      'regime:southern-han',
      'regime:southern-tang',
      'regime:northern-han',
    ]);
    // 979 关键年：政权 end=979 半开不含 979；用 978 太原府 piece 作代理
    expectAlive(978, ['regime:northern-han']);
  });

  it('@m1 都城点均有可核对出处且与 regime.capitals 一致', () => {
    const issues = validateTerritory(ROOT_DIR);
    const capitalErrors = issues.filter((i) => i.level === 'error' && i.message.includes('都城'));
    expect(capitalErrors).toEqual([]);
    expect(issues.filter((i) => i.message.includes('无坐标记录'))).toEqual([]);
    for (const item of loadCapitals(ROOT_DIR).items) {
      expect(
        item.value.sources.some(
          (source) => typeof source.locator === 'string' && source.locator.trim().length > 0,
        ),
      ).toBe(true);
    }
  });

  it('@m1 t=920 有晋、岐（PR8）', () => {
    const ids = aliveIds(920);
    expect(ids.has('regime:jin-hedong')).toBe(true);
    expect(ids.has('regime:qi-fengxiang')).toBe(true);
  });

  it('@m1 t=944 有殷与闽两个政权（PR8）', () => {
    const ids = aliveIds(944);
    expect(ids.has('regime:yin-min')).toBe(true);
    expect(ids.has('regime:min')).toBe(true);
  });

  it.todo('@m1 t=960 有北宋、有后周（PR8/PR9）');
  it('@m1 t=960 有后周（PR8；北宋由 PR9 补；闭区间显示）', () => {
    const { items, issues } = loadRegimes(ROOT_DIR);
    expect(issues).toEqual([]);
    expect(items.some((item) => item.value.id === 'regime:later-zhou')).toBe(true);
    expect(aliveIds(960).has('regime:later-zhou')).toBe(true);
  });
  it('@m1 t=907 同时有唐与后梁（闭区间显示，TR-4）', () => {
    const ids = aliveIds(907);
    expect(ids.has('regime:tang')).toBe(true);
    expect(ids.has('regime:later-liang')).toBe(true);
  });

  it('@m1 territory-hand index 含唐 endLunar 与后梁 startLunar（PR20）', () => {
    const indexPath = resolve(ROOT_DIR, 'public/data/core/territory-hand.json');
    const index = JSON.parse(readFileSync(indexPath, 'utf8')) as {
      regimes: {
        id: string;
        endLunar?: { month: number };
        startLunar?: { month: number };
      }[];
    };
    const tang = index.regimes.find((r) => r.id === 'regime:tang');
    const liang = index.regimes.find((r) => r.id === 'regime:later-liang');
    expect(tang?.endLunar?.month).toBe(4);
    expect(liang?.startLunar?.month).toBe(4);
  });
  it('@m1 已构建的 territory-hand：运行时 piece fid = 存储 geomRef.fid（TR-33）', () => {
    const stored = new Map<string, unknown>();
    for (const item of loadTerritoryPieces(ROOT_DIR).items) {
      const geomRef = item.value.props.geomRef as { fid?: unknown } | undefined;
      stored.set(String(item.value.props.id), geomRef?.fid);
    }
    const index = JSON.parse(
      readFileSync(resolve(ROOT_DIR, 'public/data/core/territory-hand.json'), 'utf8'),
    ) as { pieces: { id: string; geomRef: { fid: number } }[] };
    const layer = JSON.parse(
      readFileSync(resolve(ROOT_DIR, 'data-build/territory/piece.geojson'), 'utf8'),
    ) as { features: { properties: { id: string; fid: number } }[] };
    expect(index.pieces.length).toBeGreaterThan(0);
    expect(layer.features.length).toBe(index.pieces.length);
    const indexMismatch = index.pieces.filter((p) => p.geomRef.fid !== stored.get(p.id));
    const layerMismatch = layer.features.filter(
      (f) => f.properties.fid !== stored.get(f.properties.id),
    );
    expect(indexMismatch.map((p) => p.id)).toEqual([]);
    expect(layerMismatch.map((f) => f.properties.id)).toEqual([]);
  });
  it.todo('@m1 t=1095 有大中国、无大理（PR9）');
  it.todo('@m1 t=1127 无北宋，有南宋（1127 年五月起）与金（PR9）');
  it.todo('@m1 t=1127 有张邦昌楚且带 subYear 角标（PR9）');
  it.todo('@m1 t=1130 有刘豫齐（PR9）');
  it.todo('@m1 t=1207 有吴曦蜀（subYear 角标）（PR9）');
  it.todo('@m1 t=1234 无金（PR9）');
  it.todo('@m1 t=1278 有南宋与元（PR9）');
  it.todo('@m1 t=1279 无南宋、有元（PR9）');
});
