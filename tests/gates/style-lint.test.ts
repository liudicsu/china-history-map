import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import {
  lintFile,
  lintValue,
  lintYamlText,
  loadTerms,
  loadTermsWithIssues,
} from '../../scripts/validate/style-lint';

const here = import.meta.dirname;
const terms = loadTerms(resolve(here, '../../data-src/lint/terms.yaml'));
const badFixture = resolve(here, '../fixtures/bad/style.yaml');
const quoteFixture = resolve(here, '../fixtures/bad/style-quote.yaml');
const exemptFixture = resolve(here, '../fixtures/good/style-exempt.yaml');
const regimesFile = resolve(here, '../../data-src/regimes/907-1279.yaml');
const wikisourceLocatorsFile = resolve(here, '../../data-src/wikisource-locators.generated.yaml');
const wikisourceLocatorsPath = 'data-src/wikisource-locators.generated.yaml';

const jiaozhiIssues = (yaml: string, file = wikisourceLocatorsPath) =>
  lintYamlText(yaml, file, terms).filter((issue) => issue.message.includes('交趾'));

const loadTempTerms = (source: string) => {
  const dir = mkdtempSync(join(tmpdir(), 'style-terms-'));
  try {
    const termsFile = join(dir, 'terms.yaml');
    writeFileSync(termsFile, source);
    return loadTermsWithIssues(termsFile);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

describe('style-lint gate', () => {
  it('@m0 flags three errors in the narrative fixture', () => {
    const errors = lintFile(badFixture, terms).filter((issue) => issue.level === 'error');
    expect(errors).toHaveLength(3);
  });

  it('@m0 exempts quoted original text from the style rules', () => {
    const errors = lintFile(quoteFixture, terms).filter((issue) => issue.level === 'error');
    expect(errors).toHaveLength(2);
    expect(errors.some((issue) => issue.message.includes('抵御外族'))).toBe(false);
  });

  it('@m0 exempts attribution quotes, exonyms and unquoted attribution', () => {
    expect(lintFile(exemptFixture, terms)).toHaveLength(0);
  });

  it('@m0 reports plain exonym use in narrative as a warning', () => {
    const issues = lintValue('伪齐政权', '$.narrative', terms);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.level).toBe('warn');
  });

  it('@m1 dai-viet altNames 交趾 is allowlisted', () => {
    const records = parse(readFileSync(regimesFile, 'utf8')) as {
      id?: string;
      altNames?: { name?: string }[];
    }[];
    const daiViet = records.find((record) => record.id === 'regime:dai-viet');
    expect(daiViet?.altNames?.some((alt) => alt.name === '交趾')).toBe(true);
    const issues = lintFile(regimesFile, terms);
    const jiaozhiAltNamesIssues = issues.filter(
      (issue) => /\.altNames\[\d+\]\.name$/.test(issue.path) && issue.message.includes('交趾'),
    );
    expect(jiaozhiAltNamesIssues).toHaveLength(0);
  });

  it('@m1 allowlist matches by file + id + index-free path + value (not by $[i])', () => {
    const yaml = `
- id: regime:first
  name: x
- id: regime:dai-viet
  altNames:
    - name: 大越
      kind: self
    - name: 交趾
      kind: alias
`;
    const issues = lintYamlText(yaml, 'data-src/regimes/907-1279.yaml', terms);
    expect(issues.filter((issue) => issue.message.includes('交趾'))).toHaveLength(0);
  });

  it('@m1 same file same id but note field with 交趾 still warns', () => {
    const yaml = `
- id: regime:dai-viet
  note: 交趾 is a historical name
`;
    const issues = lintYamlText(yaml, 'data-src/regimes/907-1279.yaml', terms);
    const jiaozhiNoteIssues = issues.filter((issue) => issue.message.includes('交趾'));
    expect(jiaozhiNoteIssues.length).toBeGreaterThan(0);
    expect(jiaozhiNoteIssues.some((i) => i.level === 'warn')).toBe(true);
  });

  it('@m1 different id with altNames 交趾 still warns', () => {
    const yaml = `
- id: regime:other
  altNames:
    - name: 交趾
      kind: alias
`;
    const issues = lintYamlText(yaml, 'data-src/regimes/907-1279.yaml', terms);
    const jiaozhiIssues = issues.filter((issue) => issue.message.includes('交趾'));
    expect(jiaozhiIssues.length).toBeGreaterThan(0);
    expect(jiaozhiIssues.some((i) => i.level === 'warn')).toBe(true);
  });

  it('@m1 different file with same structure still warns', () => {
    const yaml = `
- id: regime:dai-viet
  altNames:
    - name: 交趾
      kind: alias
`;
    const issues = lintYamlText(yaml, 'data-src/regimes/other.yaml', terms);
    const jiaozhiIssues = issues.filter((issue) => issue.message.includes('交趾'));
    expect(jiaozhiIssues.length).toBeGreaterThan(0);
    expect(jiaozhiIssues.some((i) => i.level === 'warn')).toBe(true);
  });

  it('@m1 value not exactly 交趾 (e.g. 交趾郡) still warns', () => {
    const yaml = `
- id: regime:dai-viet
  altNames:
    - name: 交趾郡
      kind: alias
`;
    const issues = lintYamlText(yaml, 'data-src/regimes/907-1279.yaml', terms);
    const jiaozhiIssues = issues.filter((issue) => issue.message.includes('交趾'));
    expect(jiaozhiIssues.length).toBeGreaterThan(0);
    expect(jiaozhiIssues.some((i) => i.level === 'warn')).toBe(true);
  });

  it('@m1 allowlist does not affect other terms at same location', () => {
    const extraTerms = [...terms, { term: '交', level: 'error' as const }];
    const yaml = `
- id: regime:dai-viet
  altNames:
    - name: 交趾
      kind: alias
`;
    const issues = lintYamlText(yaml, 'data-src/regimes/907-1279.yaml', extraTerms);
    expect(issues.some((issue) => issue.message.includes('命中 交趾'))).toBe(false);
    const extra = issues.filter(
      (issue) => issue.message.includes('命中 交') && !issue.message.includes('命中 交趾'),
    );
    expect(extra).toHaveLength(1);
    expect(extra[0]?.level).toBe('error');
    expect(extra[0]?.path).toBe('$[0].altNames[0].name');
  });

  it('@m1 wikisource locators heading 交趾 is allowlisted by key', () => {
    const records = parse(readFileSync(wikisourceLocatorsFile, 'utf8')) as {
      book?: string;
      wikisourceTitle?: string;
      heading?: string | null;
    }[];
    expect(
      records.some(
        (record) => record.wikisourceTitle === '宋史/卷488' && record.heading === '交趾',
      ),
    ).toBe(true);
    const issues = lintFile(wikisourceLocatorsFile, terms);
    expect(
      issues.filter((issue) => issue.path.endsWith('.heading') && issue.message.includes('交趾')),
    ).toHaveLength(0);
  });

  it('@m1 wikisource locator allowlist is not affected by array index drift', () => {
    const target = [
      '- book: 宋史',
      '  chapter: 卷488',
      '  wikisourceTitle: 宋史/卷488',
      '  page: 卷488',
      '  revid: 2033276',
      '  heading: 交趾',
      '  sectionIndex: 1',
      '',
    ].join('\n');
    const other = [
      '- book: 宋史',
      '  chapter: 卷487',
      '  wikisourceTitle: 宋史/卷487',
      '  heading: null',
      '  sectionIndex: 0',
      '',
    ].join('\n');

    expect(jiaozhiIssues(target)).toHaveLength(0);
    expect(jiaozhiIssues(other + other + other + target)).toHaveLength(0);
  });

  it('@m1 wikisource locator allowlist requires every key and the exact heading', () => {
    const wrongTitle = jiaozhiIssues(
      ['- book: 宋史', '  wikisourceTitle: 宋史/卷487', '  heading: 交趾', ''].join('\n'),
    );
    expect(wrongTitle).toHaveLength(1);
    expect(wrongTitle[0]?.level).toBe('warn');

    const wrongField = jiaozhiIssues(
      ['- book: 宋史', '  wikisourceTitle: 宋史/卷488', '  chapter: 交趾', ''].join('\n'),
    );
    expect(wrongField).toHaveLength(1);
    expect(wrongField[0]?.level).toBe('warn');

    const wrongHeading = jiaozhiIssues(
      ['- book: 宋史', '  wikisourceTitle: 宋史/卷488', '  heading: 交趾傳', ''].join('\n'),
    );
    expect(wrongHeading).toHaveLength(1);
    expect(wrongHeading[0]?.level).toBe('warn');

    const sameRecord = [
      '- book: 宋史',
      '  wikisourceTitle: 宋史/卷488',
      '  heading: 交趾',
      '',
    ].join('\n');
    const wrongFile = jiaozhiIssues(sameRecord, 'data-src/other.yaml');
    expect(wrongFile).toHaveLength(1);
    expect(wrongFile[0]?.level).toBe('warn');

    const wrongBook = jiaozhiIssues(
      ['- book: 宋史X', '  wikisourceTitle: 宋史/卷488', '  heading: 交趾', ''].join('\n'),
    );
    expect(wrongBook).toHaveLength(1);
    expect(wrongBook[0]?.level).toBe('warn');
  });

  it('@m1 loader negatives (id+key, empty key, non-string value) each report one ERROR (term still warns)', () => {
    const source = [
      '- term: 交趾',
      '  level: warn',
      '  allow:',
      '    - file: data-src/wikisource-locators.generated.yaml',
      '      id: some-id',
      '      key: { book: 宋史 }',
      '      path: heading',
      '      value: 交趾',
      '      reason: both id and key',
      '    - file: data-src/wikisource-locators.generated.yaml',
      '      key: {}',
      '      path: heading',
      '      value: 交趾',
      '      reason: empty key',
      '    - file: data-src/wikisource-locators.generated.yaml',
      '      key: { book: 123 }',
      '      path: heading',
      '      value: 交趾',
      '      reason: non-string key value',
      '',
    ].join('\n');
    const loaded = loadTempTerms(source);
    expect(loaded.terms).toHaveLength(1);
    expect(loaded.terms[0]?.allow ?? []).toHaveLength(0);
    expect(loaded.issues).toHaveLength(3);
    for (const issue of loaded.issues) {
      expect(issue.level).toBe('error');
      expect(issue.file).toContain('terms.yaml');
      expect(issue.message).toContain('交趾');
    }
    expect(loaded.issues[0]?.path).toBe('$[0].allow[0]');
    expect(loaded.issues[0]?.message).toContain('id 与 key');
    expect(loaded.issues[1]?.path).toBe('$[0].allow[1]');
    expect(loaded.issues[1]?.message).toContain('空对象');
    expect(loaded.issues[2]?.path).toBe('$[0].allow[2]');
    expect(loaded.issues[2]?.message).toContain('非空字符串');

    const yaml = ['- book: 宋史', '  wikisourceTitle: 宋史/卷488', '  heading: 交趾', ''].join(
      '\n',
    );
    const issues = lintYamlText(yaml, wikisourceLocatorsPath, loaded.terms);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.level).toBe('warn');
    expect(issues[0]?.message).toContain('交趾');
  });

  it('@m1 allow entry with empty file reports one ERROR and no exemption (term still warns)', () => {
    const source = [
      '- term: 交趾',
      '  level: warn',
      '  allow:',
      "    - file: ''",
      '      id: regime:dai-viet',
      '      path: altNames[].name',
      '      value: 交趾',
      '      reason: empty file',
      '',
    ].join('\n');
    const loaded = loadTempTerms(source);
    expect(loaded.terms).toHaveLength(1);
    expect(loaded.terms[0]?.allow ?? []).toHaveLength(0);
    expect(loaded.issues).toHaveLength(1);
    expect(loaded.issues[0]?.level).toBe('error');
    expect(loaded.issues[0]?.path).toBe('$[0].allow[0]');
    expect(loaded.issues[0]?.message).toContain('file');

    const yaml = '- id: regime:dai-viet\n  altNames:\n    - name: 交趾\n      kind: alias\n';
    const issues = lintYamlText(yaml, 'data-src/regimes/907-1279.yaml', loaded.terms);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.level).toBe('warn');
    expect(issues[0]?.message).toContain('交趾');
  });

  it('@m1 allow entry with empty value reports one ERROR and no exemption (term still warns)', () => {
    const source = [
      '- term: 交趾',
      '  level: warn',
      '  allow:',
      '    - file: data-src/regimes/907-1279.yaml',
      '      id: regime:dai-viet',
      '      path: altNames[].name',
      "      value: ''",
      '      reason: empty value',
      '',
    ].join('\n');
    const loaded = loadTempTerms(source);
    expect(loaded.terms).toHaveLength(1);
    expect(loaded.terms[0]?.allow ?? []).toHaveLength(0);
    expect(loaded.issues).toHaveLength(1);
    expect(loaded.issues[0]?.level).toBe('error');
    expect(loaded.issues[0]?.path).toBe('$[0].allow[0]');
    expect(loaded.issues[0]?.message).toContain('value');

    const yaml = '- id: regime:dai-viet\n  altNames:\n    - name: 交趾\n      kind: alias\n';
    const issues = lintYamlText(yaml, 'data-src/regimes/907-1279.yaml', loaded.terms);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.level).toBe('warn');
    expect(issues[0]?.message).toContain('交趾');
  });

  it('@m1 allow entry missing path reports one ERROR and no exemption (term still warns)', () => {
    const source = [
      '- term: 交趾',
      '  level: warn',
      '  allow:',
      '    - file: data-src/regimes/907-1279.yaml',
      '      id: regime:dai-viet',
      '      value: 交趾',
      '      reason: missing path',
      '',
    ].join('\n');
    const loaded = loadTempTerms(source);
    expect(loaded.terms).toHaveLength(1);
    expect(loaded.terms[0]?.allow ?? []).toHaveLength(0);
    expect(loaded.issues).toHaveLength(1);
    expect(loaded.issues[0]?.level).toBe('error');
    expect(loaded.issues[0]?.path).toBe('$[0].allow[0]');
    expect(loaded.issues[0]?.message).toContain('path');

    const yaml = '- id: regime:dai-viet\n  altNames:\n    - name: 交趾\n      kind: alias\n';
    const issues = lintYamlText(yaml, 'data-src/regimes/907-1279.yaml', loaded.terms);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.level).toBe('warn');
    expect(issues[0]?.message).toContain('交趾');
  });

  it('@m1 allow entry with empty id reports one ERROR and no exemption (term still warns)', () => {
    const source = [
      '- term: 交趾',
      '  level: warn',
      '  allow:',
      '    - file: data-src/regimes/907-1279.yaml',
      "      id: ''",
      '      path: altNames[].name',
      '      value: 交趾',
      '      reason: empty id',
      '',
    ].join('\n');
    const loaded = loadTempTerms(source);
    expect(loaded.terms).toHaveLength(1);
    expect(loaded.terms[0]?.allow ?? []).toHaveLength(0);
    expect(loaded.issues).toHaveLength(1);
    expect(loaded.issues[0]?.level).toBe('error');
    expect(loaded.issues[0]?.path).toBe('$[0].allow[0]');
    expect(loaded.issues[0]?.message).toContain('id');

    const yaml = '- id: regime:dai-viet\n  altNames:\n    - name: 交趾\n      kind: alias\n';
    const issues = lintYamlText(yaml, 'data-src/regimes/907-1279.yaml', loaded.terms);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.level).toBe('warn');
    expect(issues[0]?.message).toContain('交趾');
  });

  it('@m1 allow entry with empty key value reports one ERROR and no exemption (term still warns)', () => {
    const source = [
      '- term: 交趾',
      '  level: warn',
      '  allow:',
      '    - file: data-src/wikisource-locators.generated.yaml',
      "      key: { book: '' }",
      '      path: heading',
      '      value: 交趾',
      '      reason: empty key value',
      '',
    ].join('\n');
    const loaded = loadTempTerms(source);
    expect(loaded.terms).toHaveLength(1);
    expect(loaded.terms[0]?.allow ?? []).toHaveLength(0);
    expect(loaded.issues).toHaveLength(1);
    expect(loaded.issues[0]?.level).toBe('error');
    expect(loaded.issues[0]?.path).toBe('$[0].allow[0]');
    expect(loaded.issues[0]?.message).toContain('key');

    const yaml = ['- book: 宋史', '  wikisourceTitle: 宋史/卷488', '  heading: 交趾', ''].join(
      '\n',
    );
    const issues = lintYamlText(yaml, wikisourceLocatorsPath, loaded.terms);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.level).toBe('warn');
    expect(issues[0]?.message).toContain('交趾');
  });

  it('@m1 allow entry with null key reports one ERROR and no exemption (term still warns)', () => {
    const source = [
      '- term: 交趾',
      '  level: warn',
      '  allow:',
      '    - file: data-src/wikisource-locators.generated.yaml',
      '      key: null',
      '      path: heading',
      '      value: 交趾',
      '      reason: null key',
      '',
    ].join('\n');
    const loaded = loadTempTerms(source);
    expect(loaded.terms).toHaveLength(1);
    expect(loaded.terms[0]?.allow ?? []).toHaveLength(0);
    expect(loaded.issues).toHaveLength(1);
    expect(loaded.issues[0]?.level).toBe('error');
    expect(loaded.issues[0]?.path).toBe('$[0].allow[0]');
    expect(loaded.issues[0]?.message).toContain('key');

    const yaml = ['- book: 宋史', '  wikisourceTitle: 宋史/卷488', '  heading: 交趾', ''].join(
      '\n',
    );
    const issues = lintYamlText(yaml, wikisourceLocatorsPath, loaded.terms);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.level).toBe('warn');
    expect(issues[0]?.message).toContain('交趾');
  });

  it('@m1 allow entry missing reason reports one ERROR and no exemption (term still warns)', () => {
    const source = [
      '- term: 交趾',
      '  level: warn',
      '  allow:',
      '    - file: data-src/regimes/907-1279.yaml',
      '      id: regime:dai-viet',
      '      path: altNames[].name',
      '      value: 交趾',
      '',
    ].join('\n');
    const loaded = loadTempTerms(source);
    expect(loaded.terms).toHaveLength(1);
    expect(loaded.terms[0]?.allow ?? []).toHaveLength(0);
    expect(loaded.issues).toHaveLength(1);
    expect(loaded.issues[0]?.level).toBe('error');
    expect(loaded.issues[0]?.file).toContain('terms.yaml');
    expect(loaded.issues[0]?.path).toBe('$[0].allow[0]');
    expect(loaded.issues[0]?.message).toContain('reason');

    const yaml = '- id: regime:dai-viet\n  altNames:\n    - name: 交趾\n      kind: alias\n';
    const issues = lintYamlText(yaml, 'data-src/regimes/907-1279.yaml', loaded.terms);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.level).toBe('warn');
    expect(issues[0]?.message).toContain('交趾');
  });

  it('@m1 allow entry that is not an object reports one ERROR (term still warns)', () => {
    const source = ['- term: 交趾', '  level: warn', '  allow:', '    - 交趾', ''].join('\n');
    const loaded = loadTempTerms(source);
    expect(loaded.terms).toHaveLength(1);
    expect(loaded.terms[0]?.allow ?? []).toHaveLength(0);
    expect(loaded.issues).toHaveLength(1);
    expect(loaded.issues[0]?.level).toBe('error');
    expect(loaded.issues[0]?.path).toBe('$[0].allow[0]');
    expect(loaded.issues[0]?.message).toContain('不是对象');

    const yaml = ['- id: regime:dai-viet', '  note: 交趾 here', ''].join('\n');
    const issues = lintYamlText(yaml, 'data-src/regimes/907-1279.yaml', loaded.terms);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.level).toBe('warn');
  });

  it('@m1 allow entry without id and key reports one ERROR (term still warns)', () => {
    const source = [
      '- term: 交趾',
      '  level: warn',
      '  allow:',
      '    - file: data-src/regimes/907-1279.yaml',
      '      path: note',
      '      value: 交趾',
      '      reason: no locator',
      '',
    ].join('\n');
    const loaded = loadTempTerms(source);
    expect(loaded.issues).toHaveLength(1);
    expect(loaded.issues[0]?.level).toBe('error');
    expect(loaded.issues[0]?.path).toBe('$[0].allow[0]');
    expect(loaded.issues[0]?.message).toContain('id');

    const issues = lintYamlText(
      '- id: x\n  note: 交趾\n',
      'data-src/regimes/907-1279.yaml',
      loaded.terms,
    );
    expect(issues).toHaveLength(1);
    expect(issues[0]?.level).toBe('warn');
  });

  it('@m1 allow entry with non-string id reports one ERROR (term still warns)', () => {
    const source = [
      '- term: 交趾',
      '  level: warn',
      '  allow:',
      '    - file: data-src/regimes/907-1279.yaml',
      '      id: 123',
      '      path: note',
      '      value: 交趾',
      '      reason: numeric id',
      '',
    ].join('\n');
    const loaded = loadTempTerms(source);
    expect(loaded.issues).toHaveLength(1);
    expect(loaded.issues[0]?.level).toBe('error');
    expect(loaded.issues[0]?.path).toBe('$[0].allow[0]');
    expect(loaded.issues[0]?.message).toContain('id');

    const issues = lintYamlText(
      '- id: x\n  note: 交趾\n',
      'data-src/regimes/907-1279.yaml',
      loaded.terms,
    );
    expect(issues).toHaveLength(1);
    expect(issues[0]?.level).toBe('warn');
  });

  it('@m1 allow entry with non-object key reports one ERROR (term still warns)', () => {
    const source = [
      '- term: 交趾',
      '  level: warn',
      '  allow:',
      '    - file: data-src/wikisource-locators.generated.yaml',
      '      path: heading',
      '      value: 交趾',
      '      reason: key is a list',
      '      key: []',
      '',
    ].join('\n');
    const loaded = loadTempTerms(source);
    expect(loaded.issues).toHaveLength(1);
    expect(loaded.issues[0]?.level).toBe('error');
    expect(loaded.issues[0]?.path).toBe('$[0].allow[0]');
    expect(loaded.issues[0]?.message).toContain('key');

    const yaml = ['- book: 宋史', '  wikisourceTitle: 宋史/卷488', '  heading: 交趾', ''].join(
      '\n',
    );
    const issues = lintYamlText(yaml, wikisourceLocatorsPath, loaded.terms);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.level).toBe('warn');
  });

  it('@m1 allow field that is not a list reports one ERROR (term still warns)', () => {
    const source = ['- term: 交趾', '  level: warn', '  allow: some free text', ''].join('\n');
    const loaded = loadTempTerms(source);
    expect(loaded.terms).toHaveLength(1);
    expect(loaded.terms[0]?.allow ?? []).toHaveLength(0);
    expect(loaded.issues).toHaveLength(1);
    expect(loaded.issues[0]?.level).toBe('error');
    expect(loaded.issues[0]?.path).toBe('$[0].allow');
    expect(loaded.issues[0]?.message).toContain('列表');

    const issues = lintYamlText(
      '- id: x\n  note: 交趾\n',
      'data-src/regimes/907-1279.yaml',
      loaded.terms,
    );
    expect(issues).toHaveLength(1);
    expect(issues[0]?.level).toBe('warn');
  });

  it('@m1 well-formed allow entries (id and key) produce no issues and exempt both spots', () => {
    const source = [
      '- term: 交趾',
      '  level: warn',
      '  allow:',
      '    - file: data-src/regimes/907-1279.yaml',
      '      id: regime:dai-viet',
      '      path: altNames[].name',
      '      value: 交趾',
      '      reason: id 型条目',
      '    - file: data-src/wikisource-locators.generated.yaml',
      '      key: { book: 宋史, wikisourceTitle: 宋史/卷488 }',
      '      path: heading',
      '      value: 交趾',
      '      reason: key 型条目',
      '',
    ].join('\n');
    const loaded = loadTempTerms(source);
    expect(loaded.issues).toEqual([]);
    expect(loaded.terms).toHaveLength(1);
    expect(loaded.terms[0]?.allow).toHaveLength(2);

    const byId = lintYamlText(
      '- id: regime:dai-viet\n  altNames:\n    - name: 交趾\n      kind: alias\n',
      'data-src/regimes/907-1279.yaml',
      loaded.terms,
    ).filter((issue) => issue.message.includes('交趾'));
    expect(byId).toHaveLength(0);

    const byKey = lintYamlText(
      '- book: 宋史\n  wikisourceTitle: 宋史/卷488\n  heading: 交趾\n',
      wikisourceLocatorsPath,
      loaded.terms,
    ).filter((issue) => issue.message.includes('交趾'));
    expect(byKey).toHaveLength(0);
  });

  it('@m1 the real terms.yaml loads without loader issues', () => {
    const loaded = loadTermsWithIssues(resolve(here, '../../data-src/lint/terms.yaml'));
    expect(loaded.issues).toEqual([]);
    expect(loaded.terms.length).toBe(terms.length);
  });
});
