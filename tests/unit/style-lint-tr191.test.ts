import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { lintFile, lintYamlText, loadTerms } from '../../scripts/validate/style-lint';

/**
 * TR-191：style-lint 179 条 warning 清零。
 * - 编者注释 / 标签中的「伪齐」「伪楚」「交趾」仍严格报警；
 * - altNames[] 中 kind: colloquial 的历史异名照录不报（其他 kind 照常报警）；
 * - 编者注释里以「」照录、且能在 data-src/wikisource-frozen 中逐字找到的原典引文不报；
 *   「」内只有该词本身、或冻结原典中找不到的内容，仍报警。
 */

const terms = loadTerms(resolve(import.meta.dirname, '../../data-src/lint/terms.yaml'));
const regimesFile = 'data-src/regimes/907-1279.yaml';

const hits = (yaml: string, file = 'data-src/regimes/territory/example.yaml') =>
  lintYamlText(yaml, file, terms).filter((issue) => /命中 (伪齐|伪楚|交趾)/.test(issue.message));

describe('TR-191 style-lint exemptions', () => {
  it('editor notes and labels with 伪齐 / 伪楚 / 交趾 still warn', () => {
    expect(hits('- pieceId: p\n  note: 川峡四路，未陷金、伪齐\n')).toHaveLength(1);
    expect(hits('- tr: TR-76\n  label: 近似、借 1111 谭图北宋面（伪齐地）\n')).toHaveLength(1);
    expect(hits('- id: r\n  note: 张邦昌伪楚\n')).toHaveLength(1);
    expect(hits('- pieceId: p\n  note: 兀良合台自交趾引兵入宋境\n')).toHaveLength(1);
  });

  it('colloquial altNames are historical exonyms and are not reported', () => {
    const yaml = [
      '- id: regime:liu-qi',
      '  altNames:',
      '    - { name: 大齐, kind: formal }',
      '    - { name: 伪齐, kind: colloquial }',
      '- id: regime:zhang-chu',
      '  altNames:',
      '    - { name: 伪楚, kind: colloquial }',
      '',
    ].join('\n');
    expect(hits(yaml, regimesFile)).toHaveLength(0);
  });

  it('altNames with another kind, or a note on the same record, still warn', () => {
    expect(
      hits('- id: regime:liu-qi\n  altNames:\n    - { name: 伪齐, kind: alias }\n', regimesFile),
    ).toHaveLength(1);
    expect(
      hits(
        '- id: regime:liu-qi\n  note: 伪齐\n  altNames:\n    - { name: 伪齐, kind: colloquial }\n',
        regimesFile,
      ),
    ).toHaveLength(1);
    expect(
      hits(
        '- id: regime:liu-qi\n  altNames:\n    - { name: 伪齐, kind: colloquial }\n  beginEvent: 刘豫建伪齐\n',
        regimesFile,
      ),
    ).toHaveLength(1);
  });

  it('shipped regime altNames 伪齐 / 伪楚 are exempt while terms.yaml rules stay', () => {
    const issues = lintFile(resolve(import.meta.dirname, '../../', regimesFile), terms);
    expect(
      issues.filter(
        (issue) => /\.altNames\[\d+\]\.name$/.test(issue.path) && /伪齐|伪楚/.test(issue.message),
      ),
    ).toHaveLength(0);
    expect(terms.some((term) => term.term === '伪齐' && term.level === 'warn')).toBe(true);
    expect(terms.some((term) => term.term === '伪楚' && term.level === 'warn')).toBe(true);
    expect(terms.some((term) => term.term === '交趾' && term.level === 'warn')).toBe(true);
  });

  it('verbatim 「」 quotations found in frozen sources are not reported', () => {
    expect(
      hits(
        '- pieceId: p\n  note: 己未年（1259）兀良合台「由交趾歷邕、桂，抵潭州」（《元史》卷004）\n',
      ),
    ).toHaveLength(0);
    expect(hits('- pieceId: p\n  note: 从严 1258 起不画（次年「由交趾歷邕、桂」）\n')).toHaveLength(
      0,
    );
  });

  it('editor wording outside the 「」 quotation in the same note still warns', () => {
    const issues = hits(
      '- pieceId: p\n  note: 兀良合台自交趾「引兵入宋境」（《元史》卷121）；次年「由交趾歷邕、桂」\n',
    );
    expect(issues).toHaveLength(1);
  });

  it('「」 content that is only the term itself, or not in frozen sources, still warns', () => {
    expect(hits('- pieceId: p\n  note: 宋人所谓「伪齐」\n')).toHaveLength(1);
    expect(hits('- pieceId: p\n  note: 所谓「交趾之地不存在于冻结原典的句子」\n')).toHaveLength(1);
    expect(hits('- pieceId: p\n  note: 所谓“由交趾歷邕、桂，抵潭州”\n')).toHaveLength(1);
  });

  it('shipped territory notes and windows report no 伪齐 / 伪楚 / 交趾', () => {
    for (const rel of [
      'data-src/regimes/territory/borrow-entry-years.yaml',
      'data-src/regimes/territory/borrow-windows.yaml',
      'data-src/regimes/territory/missing.yaml',
    ]) {
      const issues = lintFile(resolve(import.meta.dirname, '../../', rel), terms);
      expect(issues.filter((issue) => /命中 (伪齐|伪楚|交趾)/.test(issue.message))).toEqual([]);
    }
  });
});
