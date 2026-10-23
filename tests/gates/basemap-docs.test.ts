import { describe, expect, it } from 'vitest';
import { checkBasemapDocNumbers } from '../../scripts/validate/basemap-docs';

interface SidecarHoleFixture {
  centroid: [number, number];
  areaKm2: number;
  code: string;
  touchingCodes: string[];
}

function hole(lon: number, lat: number, areaKm2: number, code: string): SidecarHoleFixture {
  return { centroid: [lon, lat], areaKm2, code, touchingCodes: [code] };
}

const INLAND_HOLE = hole(113.1747, 35.3402, 0.749, 'CN-HA');
const AFTER_RESTORE_SD = hole(122.1623, 36.9922, 8.373, 'CN-SD');
const AFTER_RESTORE_ZJ = hole(120.2691, 30.2599, 50.03, 'CN-ZJ');
/** 只汇总、不逐条列进文档（areaKm2 < 0.001 允许摘要）。 */
const TINY_HOLE = hole(100.1, 30.2, 0.0004, 'CN-SC');

const SIDECAR = {
  file: 'core/basemap.pmtiles',
  script: 'scripts/build/basemap.ts',
  gaps: {
    parts: 42,
    toNeighbours: { count: 7, areaKm2: 123.4 },
    coastalSplit: { count: 1, areaKm2ToChina: 12.3, areaKm2ToNeighbour: 45.6 },
    restored: { count: 5, areaKm2: 67.8 },
    dropped: { count: 3, areaM2: 123.45, maxAreaM2: 60.2 },
    holesFilled: {
      inland: {
        count: 1,
        areaM2: 749000,
        holes: [INLAND_HOLE],
      },
      afterRestore: {
        count: 3,
        areaM2: 58403000,
        holes: [AFTER_RESTORE_SD, AFTER_RESTORE_ZJ, TINY_HOLE],
      },
    },
  },
};

function makeDoc(): string {
  return [
    '# OPEN ISSUES',
    '',
    '### BM-5 前一小节',
    '',
    '本小节不是 BM-6，任何数字都不参与核对：本地构建数 999 片。',
    '',
    '### BM-6 ADM2 源数据的国界内孔与缝隙碎片',
    '',
    'geoBoundaries 全量 ADM2 合并后的中国面原有 1 个内孔（(113.1747,35.3402) 0.749 km²',
    '，修武/焦作一带县界缝）已并入相邻 ADM2 单元（CN-HA）。中国面与 Natural Earth',
    '邻国面之间的缝隙碎片：本地构建数 42 片；归邻国 7 片 123.4 km²；接触海岸且接触',
    '邻国的 1 片按 Voronoi 切分：中国 12.3 km²、邻国 45.6 km²；恢复入中国合计 67.8 km²',
    '（按接触的省份并入）；丢弃 3 片 123.5 m²（容差：单片 < 1000 m²）。',
    '另有 2 处恢复碎片并入相邻单元：(122.1623,36.9922) 8.373 km² → CN-SD；',
    '(120.2691,30.2599) 50.030 km² → CN-ZJ（杭州钱塘江段），记录于 sidecar gaps.holesFilled.afterRestore。',
    '另有一个 0.0004 km² 的碎洞只作汇总，不逐条列出。',
    '',
    '### BM-7 后一小节',
    '',
    '本小节也不是 BM-6：本地构建数 7 片、丢弃 9 片 9.9 m²。',
    '',
  ].join('\n');
}

describe('@m1 basemap-docs gate', () => {
  it('@m1 accepts a BM-6 text built from the sidecar fixture', () => {
    expect(checkBasemapDocNumbers(makeDoc(), SIDECAR)).toEqual([]);
  });

  it('@m1 catches the stale “丢弃 0 片 0.0 m²” doc text', () => {
    const doc = makeDoc().replace('丢弃 3 片 123.5 m²', '丢弃 0 片 0.0 m²');
    const issues = checkBasemapDocNumbers(doc, SIDECAR);
    expect(issues).toHaveLength(2);
    expect(issues.every((issue) => issue.level === 'error')).toBe(true);
    expect(issues.every((issue) => issue.file === 'docs/OPEN_ISSUES.md')).toBe(true);
    expect(issues[0].message).toContain('丢弃片数不一致：文档 0 片，sidecar gaps.dropped.count 3');
    expect(issues[1].message).toContain(
      '丢弃面积不一致：文档 0 m²，sidecar gaps.dropped.areaM2 123.45',
    );
    expect(issues[0].path).toMatch(/^line \d+$/);
  });

  it('@m1 catches 本地构建数 off by one', () => {
    const doc = makeDoc().replace('本地构建数 42 片', '本地构建数 41 片');
    const issues = checkBasemapDocNumbers(doc, SIDECAR);
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toContain('本地构建数不一致：文档 41 片，sidecar gaps.parts 42');
  });

  it('@m1 catches a changed 归邻国 area', () => {
    const doc = makeDoc().replace('归邻国 7 片 123.4 km²', '归邻国 7 片 123.5 km²');
    const issues = checkBasemapDocNumbers(doc, SIDECAR);
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toContain(
      '归邻国面积不一致：文档 123.5 km²，sidecar gaps.toNeighbours.areaKm2 123.4',
    );
  });

  it('@m1 rejects a sidecar area that only differs in the 2nd decimal', () => {
    const sidecar = {
      ...SIDECAR,
      gaps: { ...SIDECAR.gaps, toNeighbours: { count: 7, areaKm2: 123.46 } },
    };
    const issues = checkBasemapDocNumbers(makeDoc(), sidecar);
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toContain('归邻国面积不一致：文档 123.4 km²');
    expect(issues[0].message).toContain('123.46');
  });

  it('@m1 lists a sidecar hole missing from the doc', () => {
    const doc = makeDoc().replace(' 50.030 km² → CN-ZJ（杭州钱塘江段）', '');
    const issues = checkBasemapDocNumbers(doc, SIDECAR);
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toContain('BM-6 缺少 sidecar 洞');
    expect(issues[0].message).toContain('(120.2691, 30.2599) 50.03 km² → CN-ZJ');
    expect(issues[0].message).toContain('gaps.holesFilled.afterRestore.holes[1]');
  });

  it('@m1 rejects a doc hole absent from the sidecar', () => {
    const sidecar = {
      ...SIDECAR,
      gaps: {
        ...SIDECAR.gaps,
        holesFilled: {
          ...SIDECAR.gaps.holesFilled,
          afterRestore: {
            ...SIDECAR.gaps.holesFilled.afterRestore,
            holes: [AFTER_RESTORE_SD, TINY_HOLE],
          },
        },
      },
    };
    const issues = checkBasemapDocNumbers(makeDoc(), sidecar);
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toContain(
      'BM-6 洞 (120.2691, 30.2599) 50.03 km² → CN-ZJ 在 sidecar 洞清单',
    );
  });

  it('@m1 rejects a wrong province in a hole tuple', () => {
    const doc = makeDoc().replace(
      '(122.1623,36.9922) 8.373 km² → CN-SD',
      '(122.1623,36.9922) 8.373 km² → CN-ZJ',
    );
    const issues = checkBasemapDocNumbers(doc, SIDECAR);
    expect(issues.every((issue) => issue.level === 'error')).toBe(true);
    expect(
      issues.some(
        (issue) =>
          issue.message ===
          `BM-6 洞 (122.1623, 36.9922) 8.373 km² → CN-ZJ 在 sidecar 洞清单（gaps.holesFilled.inland/afterRestore 与 validity.countryHolesFilled）中不存在`,
      ),
    ).toBe(true);
    expect(issues.some((issue) => issue.message.includes('缺少 sidecar 洞'))).toBe(true);
  });

  it('@m1 accepts a hole tuple without a province code', () => {
    const doc = makeDoc().replace(
      '(122.1623,36.9922) 8.373 km² → CN-SD',
      '(122.1623,36.9922) 8.373 km²',
    );
    expect(checkBasemapDocNumbers(doc, SIDECAR)).toEqual([]);
  });

  it('@m1 errors when the BM-6 section is missing', () => {
    const doc = makeDoc().replace('### BM-6 ', '### BM-66 ');
    const issues = checkBasemapDocNumbers(doc, SIDECAR);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      level: 'error',
      file: 'docs/OPEN_ISSUES.md',
      path: '$',
      message: '缺少 ### BM-6 小节，无法核对文档与 sidecar 数字',
    });
  });

  it('@m1 errors on a missing required phrase', () => {
    const doc = makeDoc().replace('本地构建数 42 片', '合计 42 片');
    const issues = checkBasemapDocNumbers(doc, SIDECAR);
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toContain('缺少必需短语“本地构建数');
    expect(issues[0].path).toMatch(/^line \d+$/);
  });

  it('@m1 scans only the BM-6 section', () => {
    const doc = [
      '### BM-9 马祖',
      '',
      '本地构建数 999 片；丢弃 9 片 9.9 m²。',
      '',
      '### BM-10 嵊泗本岛',
      '',
    ].join('\n');
    const issues = checkBasemapDocNumbers(doc, SIDECAR);
    expect(issues.some((issue) => issue.message.includes('缺少 ### BM-6'))).toBe(true);
    expect(issues.some((issue) => issue.message.includes('本地构建数不一致'))).toBe(false);
  });

  it('@m1 compares coastal split, restored and dropped areas against the sidecar', () => {
    const sidecar = {
      ...SIDECAR,
      gaps: {
        ...SIDECAR.gaps,
        coastalSplit: { count: 1, areaKm2ToChina: 12.4, areaKm2ToNeighbour: 45.6 },
        restored: { count: 5, areaKm2: 67.9 },
        dropped: { count: 3, areaM2: 123.45, maxAreaM2: 60.2 },
      },
    };
    const issues = checkBasemapDocNumbers(makeDoc(), sidecar);
    expect(issues).toHaveLength(2);
    expect(issues[0].message).toContain(
      '中国面积不一致：文档 12.3 km²，sidecar gaps.coastalSplit.areaKm2ToChina 12.4',
    );
    expect(issues[1].message).toContain(
      '恢复入中国合计不一致：文档 67.8 km²，sidecar gaps.restored.areaKm2 67.9',
    );
  });

  it('@m1 compares the dropped area rounded to 1 decimal', () => {
    const sidecar = {
      ...SIDECAR,
      gaps: { ...SIDECAR.gaps, dropped: { count: 3, areaM2: 123.44, maxAreaM2: 60.2 } },
    };
    const issues = checkBasemapDocNumbers(makeDoc(), sidecar);
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toContain(
      '丢弃面积不一致：文档 123.5 m²，sidecar gaps.dropped.areaM2 123.44',
    );
  });

  it('@m1 accepts the sidecar 丢弃 count as a bare integer in the doc', () => {
    const sidecar = {
      ...SIDECAR,
      gaps: { ...SIDECAR.gaps, dropped: { count: 0, areaM2: 0, maxAreaM2: 0 } },
    };
    const doc = makeDoc().replace('丢弃 3 片 123.5 m²', '丢弃 0 片 0 m²');
    expect(checkBasemapDocNumbers(doc, sidecar)).toEqual([]);
  });

  it('@m1 counts holes listed in validity.countryHolesFilled', () => {
    const sidecar = {
      ...SIDECAR,
      gaps: {
        ...SIDECAR.gaps,
        holesFilled: {
          ...SIDECAR.gaps.holesFilled,
          afterRestore: { ...SIDECAR.gaps.holesFilled.afterRestore, holes: [TINY_HOLE] },
        },
      },
      validity: { countryHolesFilled: { holes: [AFTER_RESTORE_SD, AFTER_RESTORE_ZJ] } },
    };
    expect(checkBasemapDocNumbers(makeDoc(), sidecar)).toEqual([]);
  });

  it('@m1 accepts 1.1-areaM2 docs only by decimal-safe rounding (1.15 → 1.2)', () => {
    const sidecar = {
      ...SIDECAR,
      gaps: { ...SIDECAR.gaps, dropped: { count: 3, areaM2: 1.15, maxAreaM2: 60.2 } },
    };
    const doc = makeDoc().replace('丢弃 3 片 123.5 m²', '丢弃 3 片 1.2 m²');
    expect(checkBasemapDocNumbers(doc, sidecar)).toEqual([]);
  });

  it('@m1 uses the raw hole.areaKm2 for the listable threshold (0.0009 off, 0.001 on)', () => {
    const withTiny = (areaKm2: number) => {
      const tiny = { ...TINY_HOLE, areaKm2 };
      return {
        ...SIDECAR,
        gaps: {
          ...SIDECAR.gaps,
          holesFilled: {
            ...SIDECAR.gaps.holesFilled,
            afterRestore: {
              count: 3,
              areaM2: 58403000,
              holes: [AFTER_RESTORE_SD, AFTER_RESTORE_ZJ, tiny],
            },
          },
        },
      };
    };
    // 0.0009 km² 的洞（raw < 0.001）不列出也不该报错。
    expect(checkBasemapDocNumbers(makeDoc(), withTiny(0.0009))).toEqual([]);
    // 0.001 km² 的洞必须逐条列出，缺失就是 ERROR。
    const issues = checkBasemapDocNumbers(makeDoc(), withTiny(0.001));
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toContain('缺少 sidecar 洞');
    expect(issues[0].message).toContain('(100.1, 30.2) 0.001 km²');
  });

  it('@m1 errors on a malformed province code after → instead of matching code-less', () => {
    for (const bad of ['cn-zj', 'CN-S', 'CN-SDZ']) {
      const doc = makeDoc().replace('8.373 km² → CN-SD', `8.373 km² → ${bad}`);
      const issues = checkBasemapDocNumbers(doc, SIDECAR);
      expect(issues, `bad code ${bad}`).toHaveLength(1);
      expect(issues[0].level, `bad code ${bad}`).toBe('error');
      expect(issues[0].message, `bad code ${bad}`).toContain(`省码 ${bad}`);
      expect(issues[0].message, `bad code ${bad}`).toContain('CN-XX');
    }
  });

  it('@m1 consumes doc tuples one-to-one against sidecar holes', () => {
    const sidecar = {
      ...SIDECAR,
      gaps: {
        ...SIDECAR.gaps,
        holesFilled: {
          ...SIDECAR.gaps.holesFilled,
          afterRestore: {
            count: 4,
            areaM2: 58403000,
            holes: [AFTER_RESTORE_SD, AFTER_RESTORE_SD, AFTER_RESTORE_ZJ, TINY_HOLE],
          },
        },
      },
    };
    const issues = checkBasemapDocNumbers(makeDoc(), sidecar);
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toContain('BM-6 缺少 sidecar 洞');
    expect(issues[0].message).toContain('(122.1623, 36.9922) 8.373 km² → CN-SD');
  });
});
