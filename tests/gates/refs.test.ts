import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { describe, expect, it } from 'vitest';
import {
  checkBibliographyPageReferences,
  checkVerifiedBySources,
  classifyVerifiedBy,
  loadBibliographyEntriesWithIssues,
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
    expect(classifyVerifiedBy('https://collection.sl.nsw.gov.au/record/1')).toBe(
      'unknown',
    );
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
      { id: 'fixture-book', verifiedBy: 'https://collection.sl.nsw.gov.au/record/1' },
    ]);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.level).toBe('warn');
    expect(issues[0]?.message).toContain('不是出版社页面');
  });

  it('never errors on the real bibliography (warnings leave the exit status alone)', () => {
    const { entries } = loadBibliographyEntriesWithIssues();
    const issues = checkVerifiedBySources(entries);
    expect(issues.some((issue) => issue.level === 'error')).toBe(false);
    expect(issues.length).toBeGreaterThan(0);
  });
});
