import { describe, expect, it } from 'vitest';
import { auditCapitalSiteRepaint } from '../../scripts/lib/capital-site-repaint-audit';

describe('TR-122 capital site-repaint spatial audit', () => {
  it('recomputes 907–1368 hides from painted faces and matches the table with no misses or extras', () => {
    const result = auditCapitalSiteRepaint();
    expect(result.missed, JSON.stringify(result.missed)).toEqual([]);
    expect(result.unexpected, JSON.stringify(result.unexpected)).toEqual([]);

    const linan1275 = result.linan[1275];
    expect(linan1275?.displayAlive).toBe(true);
    expect(linan1275?.expectedHidden).toBe(false);
    expect(linan1275?.hangzhouOwners).toEqual(['regime:southern-song']);
    expect(linan1275?.siteRegimes).toContain('regime:southern-song');

    const linan1276 = result.linan[1276];
    expect(linan1276?.displayAlive).toBe(true);
    expect(linan1276?.expectedHidden).toBe(true);
    expect(linan1276?.hangzhouOwners).toEqual(['regime:mongol-yuan']);
    expect(linan1276?.siteRegimes).toContain('regime:mongol-yuan');
    expect(linan1276?.siteRegimes).not.toContain('regime:southern-song');

    expect(result.linan[1277]?.displayAlive).toBe(false);
    expect(result.linan[1277]?.expectedHidden).toBe(false);

    // 缺面年份不隐藏（西夏兴庆府 1226：1207–1226 仍缺面）。
    expect(result.xia1226.displayAlive).toBe(true);
    expect(result.xia1226.siteRegimes).toEqual([]);
    expect(result.xia1226.expectedHidden).toBe(false);

    // 审计是现场空间计算，不是把常量表再抄一份做相等断言。
    expect(result.expected.length).toBe(result.tableCount);
    expect(
      result.expected.some(
        (item) => item.capitalId === 'capital:southern-song-linan' && item.year === 1276,
      ),
    ).toBe(true);

    // 金中都：几何上 1211–1214 所在南京道借面已改属，但 1211–1213 是路级首次失守例外，本城仍持。
    expect(result.zhongdu[1210]?.displayAlive).toBe(true);
    expect(result.zhongdu[1210]?.geometricHidden).toBe(false);
    expect(result.zhongdu[1210]?.expectedHidden).toBe(false);
    for (const year of [1211, 1212, 1213]) {
      const row = result.zhongdu[year];
      expect(row?.displayAlive, `${year} alive`).toBe(true);
      expect(row?.siteRegimes, `${year} owners`).toEqual(['regime:mongol-yuan']);
      expect(row?.geometricHidden, `${year} geometric`).toBe(true);
      expect(row?.expectedHidden, `${year} expected`).toBe(false);
      expect(
        result.expected.some(
          (item) => item.capitalId === 'capital:jin-zhongdu' && item.year === year,
        ),
      ).toBe(false);
    }
    expect(result.zhongdu[1214]?.displayAlive).toBe(true);
    expect(result.zhongdu[1214]?.siteRegimes).toEqual(['regime:mongol-yuan']);
    expect(result.zhongdu[1214]?.geometricHidden).toBe(true);
    expect(result.zhongdu[1214]?.expectedHidden).toBe(true);
    expect(
      result.expected.some(
        (item) => item.capitalId === 'capital:jin-zhongdu' && item.year === 1214,
      ),
    ).toBe(true);
  });
});
