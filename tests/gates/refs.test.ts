import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { describe, expect, it } from 'vitest';
import {
  checkBibliographyPageReferences,
  checkRefs,
  loadDatasetIds,
  checkPageVerifiedReferences,
  checkVerifiedBySources,
  classifyVerifiedBy,
  loadBibliographyEntriesWithIssues,
  loadDatasetLicenses,
  type BibliographyEntry,
} from '../../scripts/validate/refs';

const here = import.meta.dirname;

async function readYaml(path: string): Promise<BibliographyEntry[]> {
  return parseYaml(
    await readFile(resolve(here, '..', 'fixtures', path), 'utf8'),
  ) as BibliographyEntry[];
}

async function readJson(path: string): Promise<unknown> {
  return JSON.parse(await readFile(resolve(here, '..', 'fixtures', path), 'utf8')) as unknown;
}

describe('bibliography page locator rule @m0', () => {
  it('rejects a page locator when edition/publisher/year are null', async () => {
    const entries = await readYaml('bad/bibliography.page-without-fields.yaml');
    const entity = await readJson('bad/entity-with-page-locator.json');

    const issues = checkBibliographyPageReferences(entity, 'entity.json', entries);

    expect(issues.some((issue) => issue.level === 'error')).toBe(true);
    expect(issues[0]?.message).toContain('fixture-book');
    expect(issues[0]?.message).toContain('edition');
    expect(issues[0]?.message).toContain('publisher');
    expect(issues[0]?.message).toContain('year');
  });

  it('accepts a page locator when the edition is complete', async () => {
    const entries = await readYaml('good/bibliography.page-with-fields.yaml');
    const entity = await readJson('good/entity-with-page-locator.json');

    expect(checkBibliographyPageReferences(entity, 'entity.json', entries)).toHaveLength(0);
  });

  it('allows an incomplete entry with verified: false and a verifyNote', async () => {
    const entries = await readYaml('bad/bibliography.page-without-fields.yaml');
    const entity = await readJson('bad/entity-with-page-locator.json');
    const annotated = entries.map((entry) => ({
      ...entry,
      verified: false,
      verifyNote: '待核实：版次、出版者、出版年',
    }));

    expect(checkBibliographyPageReferences(entity, 'entity.json', annotated)).toHaveLength(0);
  });

  it('detects a structured page field as well as 页/頁/p./pp.', async () => {
    const entries = await readYaml('bad/bibliography.page-without-fields.yaml');
    for (const locator of [{ page: 12 }, '卷三 頁 12', 'vol. 3, p. 12', 'vol. 3, pp. 12-13']) {
      const entity = {
        id: 'regime:fixture',
        type: 'regime',
        sources: [{ id: 'fixture-book', license: 'PD', locator }],
      };
      expect(
        checkBibliographyPageReferences(entity, 'entity.json', entries).length,
        JSON.stringify(locator),
      ).toBeGreaterThan(0);
    }
  });

  it('ignores entries referenced without a page locator', async () => {
    const entries = await readYaml('bad/bibliography.page-without-fields.yaml');
    const entity = {
      id: 'regime:fixture',
      type: 'regime',
      sources: [{ id: 'fixture-book', license: 'PD', locator: '卷三' }],
    };

    expect(checkBibliographyPageReferences(entity, 'entity.json', entries)).toHaveLength(0);
  });
});

describe('bibliography verifiedBy strength @m0', () => {
  it('classifies weak, strong and unknown sources', () => {
    expect(classifyVerifiedBy('https://book.douban.com/subject/1')).toBe('weak');
    expect(classifyVerifiedBy('https://zh.wikipedia.org/wiki/宋史')).toBe('weak');
    expect(classifyVerifiedBy('https://baike.baidu.com/item/宋史')).toBe('weak');
    expect(classifyVerifiedBy('https://opac.nlc.cn/F?func=find-b')).toBe('strong');
    expect(classifyVerifiedBy('https://www.cambridge.org/core/books/x')).toBe('strong');
    expect(classifyVerifiedBy('https://example.com/books/1')).toBe('unknown');
  });

  it('accepts national, state, union and university library catalogue records', () => {
    for (const url of [
      'https://collection.sl.nsw.gov.au/record/74VMebgWB2eX',
      'https://catalogue.nla.gov.au/catalog/1',
      'https://search.worldcat.org/title/1021213185',
      'https://www.worldcat.org/oclc/1021213185',
      'https://lccn.loc.gov/2008042348',
      'https://catalog.loc.gov/vwebv/search?searchArg=1',
      'https://catalog.princeton.edu/catalog/99115056813506421',
      'https://catalog.library.cornell.edu/catalog/2970560',
      'https://searchworks.stanford.edu/view/1',
      'https://hollis.harvard.edu/primo-explore/fulldisplay?docid=1',
      'https://opac.lib.fudan.edu.cn/record/1',
      'https://library.ox.ac.uk/record/1',
    ]) {
      expect(classifyVerifiedBy(url), url).toBe('strong');
    }
  });

  it('does not treat arbitrary university or "library" hosts as catalogues', () => {
    for (const url of [
      'https://www.princeton.edu/news/1',
      'https://yugong.fudan.edu.cn/info/1091/9741.htm',
      'https://library.example.com/book/1',
      'https://catalog.example.org/book/1',
      'https://lib.edu/record/1',
      'https://worldcat.org.example.com/title/1',
    ]) {
      expect(classifyVerifiedBy(url), url).toBe('unknown');
    }
  });

  it('does not warn about a library catalogue verifiedBy entry', () => {
    expect(
      checkVerifiedBySources([
        { id: 'kuhn', verifiedBy: 'https://collection.sl.nsw.gov.au/record/74VMebgWB2eX' },
        { id: 'opac', verifiedBy: 'https://catalog.princeton.edu/catalog/1' },
      ]),
    ).toEqual([]);
  });

  it('warns about a weak verifiedBy entry', () => {
    const issues = checkVerifiedBySources([
      { id: 'fixture-book', verifiedBy: 'https://book.douban.com/subject/1' },
    ]);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.level).toBe('warn');
    expect(issues[0]?.file).toBe('data-src/bibliography.yaml');
    expect(issues[0]?.path).toBe('$[0].verifiedBy');
    expect(issues[0]?.message).toContain('fixture-book');
    expect(issues[0]?.message).toContain('弱来源');
  });

  it('warns about an unknown verifiedBy entry', () => {
    const issues = checkVerifiedBySources([
      { id: 'fixture-book', verifiedBy: 'https://example.com/books/1' },
    ]);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.level).toBe('warn');
    expect(issues[0]?.message).toContain('不是出版社页面');
  });

  it('records the revised 金史 as jinshi-2020 (2020, ISBN 9787101142181, Zhonghua page)', () => {
    const { entries } = loadBibliographyEntriesWithIssues();
    expect(entries.some((entry) => entry.id === 'jinshi-2019')).toBe(false);
    const jinshi = entries.find((entry) => entry.id === 'jinshi-2020');
    expect(jinshi?.year).toBe(2020);
    expect(jinshi?.isbn).toBe('9787101142181');
    expect(jinshi?.verifiedBy).toBe(
      'http://www.zhbc.com.cn/zhsj/fg/book/bookinfo.html?bookid=402885966e259cb1017134b40b1316c6',
    );
  });

  it('never errors on the real bibliography (warnings leave the exit status alone)', () => {
    const { entries } = loadBibliographyEntriesWithIssues();
    const issues = checkVerifiedBySources(entries);
    expect(issues.some((issue) => issue.level === 'error')).toBe(false);
    // Entries resolved via publisher or library catalogue records no longer warn.
    for (const id of [
      'kuhn-confucian-rule',
      'zhou-xingzheng-wudai',
      'zhou-xingzheng-song-xixia',
      'zhou-xingzheng-liao-jin',
      'zhou-xingzheng-yuan',
      'jinshi-1975',
      'jinshi-2020',
    ]) {
      expect(
        entries.some((entry) => entry.id === id),
        id,
      ).toBe(true);
      expect(
        issues.filter((issue) => issue.message.includes(`书目 ${id} `)),
        id,
      ).toEqual([]);
    }
  });
});

describe('pageVerified citations @m1', () => {
  it('accepts a volume-only locator with a pinned Wikisource textBasis', () => {
    const entity = {
      id: 'fixture:zuozhuan-citation',
      type: 'claim',
      sources: [
        {
          id: 'zuozhuan',
          license: 'PD',
          locator: '左传·哀公',
          textBasis: 'wikisource@7908334',
          pageVerified: false,
        },
      ],
    };

    expect(checkPageVerifiedReferences(entity, 'citation.yaml')).toEqual([]);
  });

  it('requires textBasis when pageVerified is false', () => {
    const entity = {
      sources: [{ id: 'zuozhuan', license: 'PD', locator: '左传·哀公', pageVerified: false }],
    };

    const issues = checkPageVerifiedReferences(entity, 'citation.yaml');
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toContain('须给出 textBasis');
  });

  it('requires textBasis to use the wikisource@<revid> form', () => {
    const entity = {
      sources: [
        {
          id: 'zuozhuan',
          license: 'PD',
          locator: '左传·哀公',
          textBasis: '7908334',
          pageVerified: false,
        },
      ],
    };

    const issues = checkPageVerifiedReferences(entity, 'citation.yaml');
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toContain('须给出 textBasis');
  });

  it('rejects a print page number when pageVerified is false', () => {
    const entity = {
      sources: [
        {
          id: 'zuozhuan',
          license: 'PD',
          locator: '左传·哀公 頁 12',
          textBasis: 'wikisource@7908334',
          pageVerified: false,
        },
      ],
    };

    const issues = checkPageVerifiedReferences(entity, 'citation.yaml');
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toContain('不应写页码');
  });

  for (const locator of [
    '左传·哀公 12页',
    '左传·哀公 第12页',
    '左传·哀公 12頁',
    '左传·哀公 第12頁',
    '左传·哀公 第十二頁',
  ]) {
    it(`rejects the suffix page form 「${locator.split(' ')[1]}」 when pageVerified is false`, () => {
      const entity = {
        sources: [
          {
            id: 'zuozhuan',
            license: 'PD',
            locator,
            textBasis: 'wikisource@7908334',
            pageVerified: false,
          },
        ],
      };

      const issues = checkPageVerifiedReferences(entity, 'citation.yaml');
      expect(issues).toHaveLength(1);
      expect(issues[0]?.message).toContain('不应写页码');
    });
  }

  it('does not mistake a volume number for a page (卷十二, 卷012)', () => {
    for (const locator of ['左传·卷十二', '资治通鉴·卷012']) {
      const entity = {
        sources: [
          {
            id: 'zuozhuan',
            license: 'PD',
            locator,
            textBasis: 'wikisource@1',
            pageVerified: false,
          },
        ],
      };
      expect(checkPageVerifiedReferences(entity, 'citation.yaml')).toEqual([]);
    }
  });

  it('rejects a non-boolean pageVerified value', () => {
    const entity = {
      sources: [
        {
          id: 'zuozhuan',
          license: 'PD',
          locator: '左传·哀公',
          textBasis: 'wikisource@7908334',
          pageVerified: 'false',
        },
      ],
    };

    const issues = checkPageVerifiedReferences(entity, 'citation.yaml');
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toContain('必须是布尔值');
  });

  it('exempts pageVerified: false citations from the bibliography page rule', async () => {
    const entries = await readYaml('bad/bibliography.page-without-fields.yaml');
    const entity = {
      id: 'regime:fixture',
      type: 'regime',
      sources: [
        {
          id: 'fixture-book',
          license: 'PD',
          locator: 'fixture-book 頁 12',
          textBasis: 'wikisource@7908334',
          pageVerified: false,
        },
      ],
    };

    expect(checkBibliographyPageReferences(entity, 'entity.json', entries)).toEqual([]);
  });
});

describe('loadDatasetLicenses', () => {
  it('throws when the dataset licenses file is missing', () => {
    expect(() => loadDatasetLicenses('/nonexistent/path/datasets.json')).toThrow(
      'Dataset licenses file not found: /nonexistent/path/datasets.json',
    );
  });
});

describe('checkRefs canonical registry regression (TR-202)', () => {
  it('accepts canonical bibliography and dataset IDs and still rejects unregistered IDs', () => {
    const { entries } = loadBibliographyEntriesWithIssues();
    const knownIds = new Set([...entries.map((entry) => entry.id), ...loadDatasetIds()]);
    const goodEntity = {
      sources: [
        { id: 'zuozhuan', license: 'PD', locator: '左传·哀公' },
        { id: 'suishu', license: 'LicenseRef-citation-only', locator: '《隋书》江南河' },
        {
          id: 'research-b',
          license: 'LicenseRef-citation-only',
          locator: 'B_geo_military_routes.md §1',
        },
        {
          id: 'state-council-guobao',
          license: 'LicenseRef-citation-only',
          locator: '全国重点文物保护单位',
        },
        { id: 'naturalearth', license: 'PD', locator: 'ne_10m_lakes' },
      ],
    };
    expect(checkRefs(goodEntity, 'good.yaml', knownIds)).toEqual([]);

    const badEntity = {
      sources: [
        { id: 'unregistered-alias-source', license: 'LicenseRef-citation-only', locator: 'x' },
      ],
    };
    const issues = checkRefs(badEntity, 'bad.yaml', knownIds);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.level).toBe('error');
    expect(issues[0]?.message).toContain('来源 id 未登记：unregistered-alias-source');
  });
});
