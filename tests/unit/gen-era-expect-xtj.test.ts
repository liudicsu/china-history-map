import { describe, expect, it } from 'vitest';
import {
  acceptCaseYear,
  assignYears,
  buildVolumeCases,
  ganzhiOfYear,
  checkOpeningEraYear,
  loadEraLookup,
  OPENING_MISMATCH_REASON,
  parseHeading,
  parseOpeningEraYear,
  parseSuiyangSuiyin,
  parseVolumeHeader,
  resolveRegime,
  TEXT_ISSUES,
  unusedIssues,
  type TextIssue,
} from '../../scripts/tools/gen-era-expect-xtj';
import type { ErasData } from '../../src/lib/era';

const eraNames = new Set([
  '建隆',
  '应历',
  '景祐',
  '重熙',
  '重和',
  '嘉定',
  '兴定',
  '德祐',
  '至元',
  '祥兴',
]);

describe('ganzhiOfYear', () => {
  it('round-trips the 60-year cycle', () => {
    const stems = '甲乙丙丁戊己庚辛壬癸';
    const branches = '子丑寅卯辰巳午未申酉戌亥';
    for (let year = 960; year <= 1279; year += 1) {
      const ganzhi = ganzhiOfYear(year);
      const offset = year - 4;
      expect(ganzhi).toBe(
        `${stems[((offset % 10) + 10) % 10]}${branches[((offset % 12) + 12) % 12]}`,
      );
    }
    expect(ganzhiOfYear(960)).toBe('庚申');
    expect(ganzhiOfYear(1279)).toBe('己卯');
  });
});

describe('parseSuiyangSuiyin', () => {
  it('parses 上章涒灘 as 庚申', () => {
    expect(parseSuiyangSuiyin('上章涒灘')).toBe('庚申');
  });

  it('accepts both 強圉 and 彊圉', () => {
    expect(parseSuiyangSuiyin('強圉赤奮若')).toBe('丁丑');
    expect(parseSuiyangSuiyin('彊圉赤奮若')).toBe('丁丑');
  });

  it('covers all 60 ganzhi exactly once from the canonical spellings', () => {
    const suiyang = [
      '閼逢',
      '旃蒙',
      '柔兆',
      '強圉',
      '著雍',
      '屠維',
      '上章',
      '重光',
      '玄黓',
      '昭陽',
    ];
    const suiyin = [
      '困敦',
      '赤奮若',
      '攝提格',
      '單閼',
      '執徐',
      '大荒落',
      '敦牂',
      '協洽',
      '涒灘',
      '作噩',
      '閹茂',
      '大淵獻',
    ];
    const seen = new Set<string>();
    for (let year = 960; year < 960 + 60; year += 1) {
      const stem = (((year - 4) % 10) + 10) % 10;
      const branch = (((year - 4) % 12) + 12) % 12;
      const parsed = parseSuiyangSuiyin(`${suiyang[stem]}${suiyin[branch]}`);
      expect(parsed).toBe(ganzhiOfYear(year));
      seen.add(parsed as string);
    }
    expect(seen.size).toBe(60);
  });
});

describe('volume opening cross-check', () => {
  const openingLines = [
    '【宋紀九十三】起著雍閹茂正月，盡上章困敦十二月，凡三年。',
    '徽宗體神合道駿烈遜功聖文仁德憲慈顯孝皇帝重和元年〈（遼天慶八年，金天輔二年）〉',
  ];

  it('parses the first era-year before the annotation', () => {
    expect(parseOpeningEraYear(openingLines, eraNames)).toEqual({
      era: '重和',
      ordinal: 1,
      label: '重和元年',
    });
  });

  it('keeps a volume whose opening era-year matches the computed year', () => {
    expect(
      checkOpeningEraYear({ era: '重和', ordinal: 1, label: '重和元年' }, [
        { regime: '北宋', era: '重和', ordinal: 1 },
      ]),
    ).toEqual({ status: 'match' });
  });

  it('skips 重和元年 when the computed start is 庚子', () => {
    expect(ganzhiOfYear(1120)).toBe('庚子');
    expect(
      checkOpeningEraYear({ era: '重和', ordinal: 1, label: '重和元年' }, [
        { regime: '北宋', era: '宣和', ordinal: 2 },
        { regime: '辽', era: '天庆', ordinal: 10 },
      ]),
    ).toEqual({ status: 'mismatch', reason: OPENING_MISMATCH_REASON });
  });

  it('does not skip a volume whose opening era-year cannot be parsed', () => {
    expect(checkOpeningEraYear(null, [{ regime: '北宋', era: '重和', ordinal: 1 }])).toEqual({
      status: 'unparsed',
    });
  });
});

describe('parseVolumeHeader', () => {
  it('accepts 著雍 as a variant of 戊', () => {
    expect(parseVolumeHeader(['【宋紀七十三】起著雍敦牂正月，盡十二月，凡一年。'])).toMatchObject({
      ganzhi: '戊午',
      quote: '起著雍敦牂正月',
    });
  });

  it('accepts a header without 起', () => {
    expect(
      parseVolumeHeader(['【宋紀七十七】玄黓閹茂正月，盡闕逢困敦六月，凡二年有奇。']),
    ).toMatchObject({ ganzhi: '壬戌', quote: '玄黓閹茂正月' });
  });

  it('does not fall back to the 盡 part', () => {
    expect(
      parseVolumeHeader(['【宋紀一百十三】起昭陽赤備若十月，盡閼逢攝提格六月，凡九月。']),
    ).toMatchObject({ ganzhi: '癸丑', quote: '起昭陽赤備若十月' });
  });

  it('accepts 卷001 without 【】 or 起 after the marker', () => {
    expect(parseVolumeHeader(['宋紀一〈起上章涒灘正月，盡十二月，凡一年。〉'])).toMatchObject({
      ganzhi: '庚申',
      quote: '起上章涒灘正月',
    });
  });

  it('accepts 卷053 with a simplified marker and a full-width space', () => {
    expect(
      parseVolumeHeader(['【宋纪五十三】　起玄黓执徐九月，盡昭阳大荒落七月，凡十一月。']),
    ).toMatchObject({ ganzhi: '壬辰', quote: '起玄黓执徐九月' });
  });

  it('accepts 卷097 starting with 起 without a 紀 marker', () => {
    expect(parseVolumeHeader(['起柔兆敦牂七月，盡強圉協洽四月，凡十月。'])).toMatchObject({
      ganzhi: '丙午',
      quote: '起柔兆敦牂七月',
    });
  });
});

describe('parseHeading', () => {
  it('parses 建隆元年〈遼應曆十年〉', () => {
    expect(parseHeading('建隆元年〈遼應曆十年〉', eraNames)).toMatchObject({
      era: '建隆',
      ordinal: 1,
      label: '建隆元年',
      annotation: [{ era: '应历', label: '应历十年', regime: '辽' }],
    });
  });

  it('parses 景祐四年〈（遼重熙六年）〉', () => {
    expect(
      parseHeading(
        '仁宗體天法道大通極功全德神文聖武睿哲明孝皇帝景祐四年〈（遼重熙六年）〉',
        eraNames,
      ),
    ).toMatchObject({
      era: '景祐',
      ordinal: 4,
      label: '景祐四年',
      annotation: [{ era: '重熙', label: '重熙六年', regime: '辽' }],
    });
  });

  it('parses 嘉定十年〈（金興定元年，蒙古太祖十二年）〉 and skips 蒙古', () => {
    expect(
      parseHeading(
        '甯宗法天備道純德茂功仁文哲武聖睿恭孝皇帝嘉定十年〈（金興定元年，蒙古太祖十二年）〉',
        eraNames,
      ),
    ).toMatchObject({
      era: '嘉定',
      ordinal: 10,
      label: '嘉定十年',
      annotation: [{ era: '兴定', label: '兴定元年', regime: '金' }],
    });
  });

  it('parses 德祐元年〈（元至元十二年）〉', () => {
    expect(parseHeading('帝㬎德祐元年〈（元至元十二年）〉', eraNames)).toMatchObject({
      era: '德祐',
      ordinal: 1,
      label: '德祐元年',
      annotation: [{ era: '至元', label: '至元十二年', regime: '元' }],
    });
  });

  it('parses 至元十五年〈（宋祥興元年）〉', () => {
    expect(
      parseHeading('世祖聖德神功文武皇帝至元十五年〈（宋祥興元年）〉', eraNames),
    ).toMatchObject({
      era: '至元',
      ordinal: 15,
      label: '至元十五年',
      annotation: [{ era: '祥兴', label: '祥兴元年', regime: '宋' }],
    });
  });

  it('rejects a biography line without an era-year before 〈', () => {
    expect(
      parseHeading('太祖啓運立極英武睿文神德聖功至明大孝皇帝〈帝諱匡胤，姓趙氏〉', eraNames),
    ).toBeNull();
  });
});

describe('resolveRegime', () => {
  const data = {
    eras: [
      { id: 'era:ddbc-616', regimeId: 'regime:mongol-yuan', name: '至元' },
      { id: 'era:ddbc-999', regimeId: 'regime:southern-song', name: '祥兴' },
    ],
    regimes: [
      {
        id: 'regime:mongol-yuan',
        name: '大蒙古国/元',
        nameTrad: '元',
        ddbcDynastyId: null,
        selfName: [
          { name: '大蒙古国', from: 1206, to: 1271 },
          { name: '大元', from: 1271, to: 1368 },
        ],
      },
      {
        id: 'regime:southern-song',
        name: '南宋',
        nameTrad: '南宋',
        ddbcDynastyId: null,
      },
    ],
  } as unknown as ErasData;
  const lookup = loadEraLookup(data);

  it('@m1 uses the selfName segment for the case year', () => {
    expect(resolveRegime('元', '至元', 1270, lookup)).toBe('大蒙古国');
    expect(resolveRegime('元', '至元', 1275, lookup)).toBe('大元');
  });

  it('@m1 matches the annotation prefix against nameTrad and each selfName name', () => {
    expect(resolveRegime('元', '至元', 1275, lookup)).toBe('大元');
    expect(resolveRegime('大元', '至元', 1275, lookup)).toBe('大元');
    expect(resolveRegime('大蒙古国', '至元', 1270, lookup)).toBe('大蒙古国');
  });

  it('@m1 resolves the 宋 prefix to the actual Song regime', () => {
    expect(resolveRegime('宋', '祥兴', 1278, lookup)).toBe('南宋');
  });
});

describe('assignYears', () => {
  it('uses gap numbering within the same era', () => {
    expect(
      assignYears(
        [
          { era: '元豐', ordinal: 1 },
          { era: '元豐', ordinal: 5 },
          { era: '元豐', ordinal: 6 },
        ],
        1078,
      ),
    ).toEqual([1078, 1082, 1083]);
  });

  it('increments by one on an era change', () => {
    expect(
      assignYears(
        [
          { era: '元豐', ordinal: 8 },
          { era: '元祐', ordinal: 1 },
          { era: '元祐', ordinal: 2 },
        ],
        1085,
      ),
    ).toEqual([1085, 1086, 1087]);
  });
});

describe('TEXT_ISSUES', () => {
  const context = {
    page: '卷T',
    wikisourceTitle: '續資治通鑑/卷T',
    revid: 1,
    header: { ganzhi: '庚申', quote: '起上章涒灘正月' },
  };
  const resolveRegime = (prefix: string): string => prefix;

  it('skips a case but still advances the year with its heading', () => {
    const issue: TextIssue = {
      page: '卷T',
      heading: '景祐元年',
      action: 'skip-case',
      reason: 'test',
    };
    const result = buildVolumeCases(
      context,
      [
        {
          heading: { era: '建隆', ordinal: 1, label: '建隆元年', annotation: [] },
          quote: '建隆元年',
        },
        {
          heading: { era: '景祐', ordinal: 1, label: '景祐元年', annotation: [] },
          quote: '景祐元年',
        },
        {
          heading: { era: '嘉定', ordinal: 1, label: '嘉定元年', annotation: [] },
          quote: '嘉定元年',
        },
      ],
      960,
      resolveRegime,
      [issue],
    );
    expect(result.cases.map((entry) => entry.y)).toEqual([960, 962]);
    expect(result.skipped).toEqual([{ quote: '景祐元年', reason: 'test' }]);
    expect(result.appliedIssues).toEqual([issue]);
  });

  it('drops only the matching annotation label', () => {
    const issue: TextIssue = {
      page: '卷T',
      heading: '嘉定十年',
      action: 'drop-annotation',
      label: '金天會十一年',
      reason: 'test',
    };
    const result = buildVolumeCases(
      context,
      [
        {
          heading: {
            era: '嘉定',
            ordinal: 10,
            label: '嘉定十年',
            annotation: [
              { era: '天会', label: '天会十一年', regime: '金' },
              { era: '重熙', label: '重熙六年', regime: '辽' },
            ],
          },
          quote: '嘉定十年',
        },
      ],
      1217,
      resolveRegime,
      [issue],
    );
    expect(result.cases[0]?.testCase.expect.includes).toEqual([
      '嘉定十年',
      { label: '重熙六年', regime: '辽' },
    ]);
    expect(result.appliedIssues).toEqual([issue]);
  });

  it('rewrites 遼太康 to 大康 with the 辽 regime', () => {
    const issue: TextIssue = {
      action: 'variant',
      regime: '遼',
      textEra: '太康',
      dataEra: '大康',
      reason: 'test',
    };
    const result = buildVolumeCases(
      context,
      [
        {
          heading: {
            era: '大安',
            ordinal: 1,
            label: '大安元年',
            annotation: [{ era: '太康', label: '太康元年', regime: '辽' }],
          },
          quote: '大安元年',
        },
      ],
      1085,
      resolveRegime,
      [issue],
    );
    expect(result.cases[0]?.testCase.expect.includes).toEqual([
      '大安元年',
      { label: '大康元年', regime: '辽' },
    ]);
    expect(result.appliedIssues).toEqual([issue]);
  });

  it('reports issues that were not applied', () => {
    const missing = unusedIssues(new Set());
    expect(missing).toHaveLength(TEXT_ISSUES.length);
    expect(unusedIssues(new Set([TEXT_ISSUES[0] as TextIssue]))).not.toContain(TEXT_ISSUES[0]);
  });
});

describe('acceptCaseYear', () => {
  it('keeps the first case for a duplicate year', () => {
    const seen = new Set<number>();
    expect(acceptCaseYear(960, seen)).toEqual({ accepted: true });
    expect(acceptCaseYear(960, seen)).toEqual({ accepted: false, reason: 'duplicate y' });
  });

  it('rejects years outside 960–1279', () => {
    const seen = new Set<number>();
    expect(acceptCaseYear(959, seen)).toEqual({ accepted: false, reason: 'out of range' });
    expect(acceptCaseYear(1280, seen)).toEqual({ accepted: false, reason: 'out of range' });
    expect(seen.size).toBe(0);
  });
});
