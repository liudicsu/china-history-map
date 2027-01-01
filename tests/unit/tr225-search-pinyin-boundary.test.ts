/**
 * TR-225 — 全拼按汉字音节边界匹配、排序与输入边界。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { pinyinInitials, pinyinKeys } from '@/lib/search/pinyin';
import { buildSearchEntries, searchUnits } from '@/lib/search/search';
import type { UnitIndex } from '@/map/unit-index';

type Fixture = {
  id: string;
  name: string;
  modern?: string;
  level?: string;
  vf?: number;
  vt?: number;
};

function entriesOf(fixtures: Fixture[], pinyin = true) {
  const index: UnitIndex = { schema: 'unit-index/1', units: {}, places: {} };
  for (const f of fixtures) {
    const placeId = `place:${f.id}`;
    index.units[f.id] = {
      name: f.name,
      level: f.level ?? 'r2',
      vf: f.vf ?? 960,
      vt: f.vt ?? 1279,
      parents: [],
      placeId,
      seat: { lng: 120, lat: 30 },
    };
    index.places[placeId] = { name: f.modern ?? '无关今地' };
  }
  return buildSearchEntries(index, pinyin ? pinyinKeys : undefined);
}

function ids(entries: ReturnType<typeof entriesOf>, query: string, year?: number): string[] {
  return searchUnits(entries, query, year == null ? undefined : { year }).flatMap((g) =>
    g.hits.map((h) => h.unitId),
  );
}

const base = entriesOf([
  { id: 'changzhou', name: '常州', level: 'r1' },
  { id: 'zhangzhou', name: '漳州', level: 'r1' },
  { id: 'hangzhou', name: '杭州' },
  { id: 'modern-hangzhou', name: '临安府', modern: '杭州市' },
  { id: 'modern-changzhou', name: '晋陵县', modern: '常州市' },
  { id: 'modern-zhangzhou', name: '龙溪县', modern: '漳州市' },
]);

describe('TR-225 全拼音节边界', () => {
  it('保留古地名与今地名的音节起始偏移', () => {
    const entry = base.find((e) => e.unitId === 'modern-hangzhou')!;
    expect(entry.pinyinFull).toBe('linanfu');
    expect(entry.pinyinOffsets).toEqual([0, 3, 5]);
    expect(entry.modernPinyinFull).toBe('hangzhoushi');
    expect(entry.modernPinyinOffsets).toEqual([0, 4, 8]);
    expect(entry.modernStemPinyinOffsets).toEqual([0, 4]);
  });

  it('hangzhou 只命中杭州及其今地名，不误命中常州和漳州', () => {
    const hang = ids(base, 'hangzhou');
    expect(hang).toEqual(['hangzhou', 'modern-hangzhou']);
    for (const id of ['changzhou', 'zhangzhou', 'modern-changzhou', 'modern-zhangzhou']) {
      expect(hang).not.toContain(id);
    }
    expect(ids(base, 'changzhou')).toEqual(['changzhou', 'modern-changzhou']);
    expect(ids(base, 'zhangzhou')).toEqual(['zhangzhou', 'modern-zhangzhou']);
  });

  it('支持起点音节的前缀与后段音节匹配，拒绝音节内部子串', () => {
    for (const q of ['hang', 'hangz']) {
      expect(ids(base, q)).toEqual(['hangzhou', 'modern-hangzhou']);
    }
    expect(new Set(ids(base, 'zhou'))).toEqual(
      new Set([
        'changzhou',
        'zhangzhou',
        'hangzhou',
        'modern-hangzhou',
        'modern-changzhou',
        'modern-zhangzhou',
      ]),
    );
    for (const q of ['angzhou', 'ngzhou', 'ang', 'gzhou', 'hou']) {
      expect(ids(base, q), q).toEqual([]);
    }
    expect(ids(base, 'an')).toContain('modern-hangzhou');
  });

  it('自定义提取器未提供音节时不回退到任意子串匹配', () => {
    const entries = base.map((e) => {
      const copy = { ...e };
      delete copy.pinyinOffsets;
      delete copy.modernPinyinOffsets;
      delete copy.modernStemPinyinOffsets;
      return copy;
    });
    expect(ids(entries, 'hangzhou')).toEqual(['hangzhou', 'modern-hangzhou']);
    expect(ids(entries, 'zhou')).toEqual([]);
  });

  it('归一大小写、半角与全角空格、连字符和撇号', () => {
    for (const q of [
      'Hang Zhou',
      'hang-zhou',
      '  hang   zhou  ',
      'hang　zhou',
      '　HANGZHOU　',
      'ｈａｎｇ　ｚｈｏｕ',
      'hang－zhou',
      "hang'zhou",
    ]) {
      expect(ids(base, q), q).toEqual(['hangzhou', 'modern-hangzhou']);
    }
    for (const q of ['CHANG ZHOU', 'chang　zhou', 'Chang-Zhou']) {
      expect(ids(base, q), q).toEqual(['changzhou', 'modern-changzhou']);
    }

    const entries = entriesOf([
      { id: 'xian', name: '西安' },
      { id: 'xian-single', name: '先' },
      { id: 'changan', name: '长安' },
    ]);
    for (const q of ["XI'AN", 'XI’AN', 'xi-an', 'xi an']) {
      expect(ids(entries, q), q).toEqual(['xian']);
    }
    expect(ids(entries, 'xian')).toEqual(expect.arrayContaining(['xian', 'xian-single']));
    expect(ids(entries, "chang'an")).toEqual(['changan']);
  });

  it('显式分隔符必须位于音节边界', () => {
    for (const q of ['han gzhou', 'hangz-hou', 'ha-ngzhou', "hangzh'ou", 'CHANGZ HOU']) {
      expect(ids(base, q), q).toEqual([]);
    }
    // 后一个合法的中段起点仍可匹配。
    const repeated = entriesOf([{ id: 'repeated', name: '安安安' }]);
    expect(ids(repeated, 'an-an')).toEqual(['repeated']);
  });

  it('保留首字母简拼、今地名、简繁体、去音调和多音字', () => {
    const entries = entriesOf([
      { id: 'hz', name: '杭州' },
      { id: 'modern', name: '钱塘县', modern: '杭州市' },
      { id: 'yt', name: '應天府', modern: '商丘市' },
      { id: 'cq', name: '重慶' },
      { id: 'bj', name: '北京' },
      { id: 'kf', name: '开封' },
    ]);
    expect(new Set(ids(entries, 'hz'))).toEqual(new Set(['hz', 'modern']));
    expect(new Set(ids(entries, 'H-Z'))).toEqual(new Set(['hz', 'modern']));
    expect(ids(entries, 'bj')).toEqual(['bj']);
    expect(ids(entries, 'kf')).toEqual(['kf']);
    expect(ids(entries, '杭州市')).toEqual(['modern']);
    expect(ids(entries, '商丘')).toEqual(['yt']);
    expect(ids(entries, '應天府')).toEqual(['yt']);
    expect(ids(entries, '应天府')).toEqual(['yt']);
    expect(ids(entries, '应天府', 1100)).toEqual(['yt']);
    for (const q of ['yingtianfu', 'Yīngtiānfǔ', 'YĪNGTIĀNFU'.normalize('NFD'), 'yīng tiān fǔ']) {
      expect(ids(entries, q), q).toEqual(['yt']);
    }
    expect(pinyinKeys('重庆').full).toBe('chongqing');
    expect(entries.find((e) => e.unitId === 'cq')?.pinyinFull).toBe('chongqing');
    expect(ids(entries, 'chongqing')).toEqual(['cq']);
    expect(ids(entries, 'cq')).toEqual(['cq']);

    // 未加载全拼或仅支持首字母的旧提取器仍可搜索。
    expect(ids(entriesOf([{ id: 'hz', name: '杭州' }], false), '杭州')).toEqual(['hz']);
    const index: UnitIndex = {
      schema: 'unit-index/1',
      units: {
        hz: { name: '杭州', parents: [], placeId: 'p' },
      },
      places: { p: { name: '杭州市' } },
    };
    expect(ids(buildSearchEntries(index, pinyinInitials), 'hz')).toEqual(['hz']);
  });
});

describe('TR-225 搜索排序', () => {
  it('精确中文与今地名 > 前缀中文 > 起点全拼 > 中段全拼 > 首字母简拼', () => {
    // 使用同一查询串联全部层级；拉丁字母名称是用于覆盖字面匹配的测试夹具。
    // 海阿南的全拼为 hai|a|nan，不包含 han，但首字母恰为 han。
    const entries = entriesOf([
      { id: 'initials', name: '海阿南', level: 'regime-direct' },
      { id: 'middle', name: '武汉', level: 'regime-direct' },
      { id: 'start-modern', name: '宁羌', modern: '汉中市', level: 'r1' },
      { id: 'start', name: '汉中', level: 'r1' },
      { id: 'prefix-modern', name: '甲地', modern: 'han府', level: 'r1' },
      { id: 'prefix', name: 'han县', level: 'r1' },
      { id: 'exact-modern', name: '乙地', modern: 'han', level: 'county' },
      { id: 'exact', name: 'han', level: 'county' },
    ]);
    expect(pinyinKeys('海阿南')).toEqual({
      initials: 'han',
      full: 'haianan',
      syllables: ['hai', 'a', 'nan'],
    });
    expect(ids(entries, 'han')).toEqual([
      'exact',
      'exact-modern',
      'prefix',
      'prefix-modern',
      'start',
      'start-modern',
      'middle',
      'initials',
    ]);
  });

  it('中文精确匹配与前缀按历史名、今地名排序', () => {
    const entries = entriesOf([
      { id: 'prefix-modern', name: '丙地', modern: '应天府东', level: 'r1' },
      { id: 'prefix', name: '应天府路', level: 'r1' },
      { id: 'exact-modern', name: '丁地', modern: '应天府', level: 'county' },
      { id: 'exact', name: '應天府', level: 'county' },
    ]);
    for (const q of ['应天府', '應天府']) {
      expect(ids(entries, q)).toEqual(['exact', 'exact-modern', 'prefix', 'prefix-modern']);
    }
  });

  it('拼音各层级严格排序，同分沿用行政层级与在置年份', () => {
    const entries = entriesOf([
      { id: 'middle-modern', name: '甲', modern: '杭州', level: 'r1' },
      { id: 'middle', name: '常州', level: 'r2' },
      { id: 'start-modern-prefix', name: '乙', modern: '周口市', level: 'r1' },
      { id: 'start-prefix', name: '周口', level: 'county' },
      { id: 'exact-modern', name: '丙', modern: '周', level: 'r1' },
      { id: 'exact', name: '周', level: 'county' },
      { id: 'tie-inactive', name: '周县', level: 'r2', vf: 960, vt: 1000 },
      { id: 'tie-active', name: '周府', level: 'r2', vf: 1000, vt: 1200 },
    ]);
    expect(ids(entries, 'zhou', 1100)).toEqual([
      'exact',
      'exact-modern',
      'tie-active',
      'tie-inactive',
      'start-prefix',
      'start-modern-prefix',
      'middle',
      'middle-modern',
    ]);
  });
});

describe('TR-225 输入边界', () => {
  it('空输入、纯空白和纯符号返回空结果', () => {
    for (const q of [
      '',
      ' ',
      '   ',
      '　　',
      '\t\n',
      '---',
      '!!!',
      '/@#',
      "'’",
      '－＿',
      '县:---',
      '府：/ @ #',
      '\u0301',
    ]) {
      expect(searchUnits(base, q), JSON.stringify(q)).toEqual([]);
    }
  });

  it('超长输入快速返回空结果且不截断成有效前缀', () => {
    const queries = [
      'a'.repeat(500),
      '杭'.repeat(500),
      'a'.repeat(2000),
      '杭'.repeat(2000),
      '-'.repeat(2000),
      ' '.repeat(2000),
      'hangzhou'.repeat(250),
      'hangzhou-' + 'x'.repeat(200),
      '县:' + '杭'.repeat(500),
    ];
    const started = performance.now();
    for (const q of queries) {
      expect(() => searchUnits(base, q)).not.toThrow();
      expect(searchUnits(base, q)).toEqual([]);
    }
    expect(performance.now() - started).toBeLessThan(2000);
  });

  it('保留合法类型前缀搜索', () => {
    const entries = entriesOf([
      { id: 'county', name: '杭州县', level: 'county' },
      { id: 'r2', name: '杭州', level: 'r2' },
    ]);
    expect(ids(entries, '县:hang zhou')).toEqual(['county']);
    expect(ids(entries, '县：杭州')).toEqual(['county']);
  });

  it('pinyin-pro 仍只由懒加载模块引用', () => {
    const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');
    expect(read('src/lib/search/pinyin.ts')).toMatch(/from 'pinyin-pro'/);
    expect(read('src/search/SearchPalette.tsx')).toContain("import('@/lib/search/pinyin')");
    for (const path of [
      'src/search/SearchPalette.tsx',
      'src/lib/search/search.ts',
      'src/lib/search/normalize.ts',
      'src/lib/search/index.ts',
    ]) {
      expect(read(path), path).not.toMatch(
        /from\s+['"](?:pinyin-pro|[^'"]*lib\/search\/pinyin|\.\/pinyin)['"]/,
      );
    }
  });
});
