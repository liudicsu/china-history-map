import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { lintFile, lintValue, lintYamlText, loadTerms } from '../../scripts/validate/style-lint';

const here = import.meta.dirname;
const terms = loadTerms(resolve(here, '../../data-src/lint/terms.yaml'));
const badFixture = resolve(here, '../fixtures/bad/style.yaml');
const quoteFixture = resolve(here, '../fixtures/bad/style-quote.yaml');
const exemptFixture = resolve(here, '../fixtures/good/style-exempt.yaml');
const regimesFile = resolve(here, '../../data-src/regimes/907-1279.yaml');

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

  it('@m1 allow entry missing reason is ignored (term still warns)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'style-allow-'));
    try {
      const termsFile = join(dir, 'terms.yaml');
      writeFileSync(
        termsFile,
        [
          '- term: 交趾',
          '  level: warn',
          '  allow:',
          '    - file: data-src/regimes/907-1279.yaml',
          '      id: regime:dai-viet',
          '      path: altNames[].name',
          '      value: 交趾',
          '',
        ].join('\n'),
      );
      const loaded = loadTerms(termsFile);
      expect(loaded).toHaveLength(1);
      expect(loaded[0]?.allow ?? []).toHaveLength(0);
      const yaml = '- id: regime:dai-viet\n  altNames:\n    - name: 交趾\n      kind: alias\n';
      const issues = lintYamlText(yaml, 'data-src/regimes/907-1279.yaml', loaded);
      expect(issues).toHaveLength(1);
      expect(issues[0]?.level).toBe('warn');
      expect(issues[0]?.message).toContain('交趾');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
