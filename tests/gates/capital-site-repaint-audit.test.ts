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
  });
});
