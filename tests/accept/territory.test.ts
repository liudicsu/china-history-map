import { describe, expect, it } from 'vitest';
import { ROOT_DIR } from '../../scripts/lib/io';
import { aliveIn, loadRegimes } from '../../scripts/lib/regimes';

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
  // 当 PR10 落地疆域数据后，此 todo 变为真实断言：expect(validateTerritory(undefined, { strictCoverage: true }).filter(e => e.level === 'error')).toEqual([])
  it.todo(
    '@m1 疆域层非空，validateTerritory(ROOT_DIR, { strictCoverage: true }) 无 error：907–1279 逐年覆盖以 ERROR 模式通过（PR10）',
  );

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

  it.todo('@m1 t=960 有北宋、无后周（PR8/PR9）');
  it('@m1 t=960 无后周（PR8；北宋由 PR9 补）', () => {
    const { items, issues } = loadRegimes(ROOT_DIR);
    expect(issues).toEqual([]);
    expect(
      items.some((item) => item.value.id === 'regime:later-zhou')
    ).toBe(true);
    expect(aliveIds(960).has('regime:later-zhou')).toBe(false);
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
