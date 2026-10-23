import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  checkAttributionConsistency,
  ATTRIBUTION_FILES,
  readAttributionFiles,
} from '../../scripts/validate/attribution-consistency';
import {
  GEOBOUNDARIES_ATTRIBUTION,
  PRC_BASELINES_NOTE,
  FUJIAN_XZQH_NOTE,
} from '../../scripts/lib/basemap';

function makeValidFiles(): Record<string, string> {
  const requiredAttribution = GEOBOUNDARIES_ATTRIBUTION;
  const prcNote = PRC_BASELINES_NOTE;
  const fujianNote = FUJIAN_XZQH_NOTE;
  const dataMd = [
    '# DATA',
    '',
    '| core | 自建、geoBoundaries CHN ADM2（PDDL）、Maddison（CC BY 4.0） |',
    '',
    '## §13',
    '',
    `| L10 | geoBoundaries CHN ADM2 上游 | 许可按 PDDL-1.0 处理；署名为单行“${requiredAttribution}”（负责人 2026-10-23 决定），README 与地图 attribution 都显示 |`,
  ].join('\n');

  return {
    'README.md': `# 项目\n\n${requiredAttribution}\n`,
    'public/data/core/LICENSE.md': `# 许可\n\n## 数据来源\n\n${prcNote}\n\n${fujianNote}\n\n## 署名\n\n${requiredAttribution}\n`,
    'src/lib/attribution.ts': `// attribution\n// ${requiredAttribution}\n`,
    'scripts/validate/datasets.json': JSON.stringify({
      'geoboundaries-chn-adm2': {
        license: 'PDDL-1.0',
        attribution: [requiredAttribution],
        note: '上游授权存疑（标 PDDL 1.0，实为国家基础地理信息 1:400 万县界，经无 LICENSE 的个人仓库转发），所有者 2026-10-22 决定接受风险，可进入 release 数据；见 DATA §13 L10',
      },
    }),
    'public/data/ATTRIBUTION.md': `# 署名\n\n- geoboundaries-chn-adm2：${requiredAttribution}\n`,
    'docs/DATA_LICENSES.md': `# 许可\n\n- geoboundaries-chn-adm2：${requiredAttribution}\n`,
    'docs/DATA.md': dataMd,
  };
}

describe('attribution-consistency gate', () => {
  it('valid fixture yields no errors', () => {
    const issues = checkAttributionConsistency(makeValidFiles());
    expect(issues).toEqual([]);
  });

  it('rejects geoBoundaries with CC BY 4.0 on same line', () => {
    const files = makeValidFiles();
    files['README.md'] = 'geoBoundaries (CC BY 4.0, Runfola et al. 2020)';
    const issues = checkAttributionConsistency(files);
    expect(issues.some((i) => i.message.includes('同一行出现 geoBoundaries 与 CC BY'))).toBe(true);
  });

  it('rejects geoBoundaries with CC-BY-4.0 on same line', () => {
    const files = makeValidFiles();
    files['README.md'] = 'geoBoundaries (CC-BY-4.0, Runfola et al. 2020)';
    const issues = checkAttributionConsistency(files);
    expect(issues.some((i) => i.message.includes('同一行出现 geoBoundaries 与 CC BY'))).toBe(true);
  });

  it('rejects geoBoundaries with CC BY 3.0 IGO on same line', () => {
    const files = makeValidFiles();
    files['README.md'] = 'geoBoundaries (CC BY 3.0 IGO)';
    const issues = checkAttributionConsistency(files);
    expect(issues.some((i) => i.message.includes('同一行出现 geoBoundaries 与 CC BY'))).toBe(true);
  });

  it('rejects geoBoundaries with CC-BY on same line', () => {
    const files = makeValidFiles();
    files['README.md'] = 'geoBoundaries (CC-BY)';
    const issues = checkAttributionConsistency(files);
    expect(issues.some((i) => i.message.includes('同一行出现 geoBoundaries 与 CC BY'))).toBe(true);
  });

  it('accepts geoBoundaries with CC BY-NC 4.0 on same line (negative lookahead)', () => {
    const files = makeValidFiles();
    files['README.md'] = 'geoBoundaries (CC BY-NC 4.0)';
    const issues = checkAttributionConsistency(files);
    expect(issues.some((i) => i.message.includes('同一行出现 geoBoundaries 与 CC BY'))).toBe(false);
  });

  it('accepts geoBoundaries with CC BY-SA 4.0 on same line (negative lookahead)', () => {
    const files = makeValidFiles();
    files['README.md'] = 'geoBoundaries (CC BY-SA 4.0)';
    const issues = checkAttributionConsistency(files);
    expect(issues.some((i) => i.message.includes('同一行出现 geoBoundaries 与 CC BY'))).toBe(false);
  });

  it('accepts geoBoundaries with CC BY-ND 4.0 on same line (negative lookahead)', () => {
    const files = makeValidFiles();
    files['README.md'] = 'geoBoundaries (CC BY-ND 4.0)';
    const issues = checkAttributionConsistency(files);
    expect(issues.some((i) => i.message.includes('同一行出现 geoBoundaries 与 CC BY'))).toBe(false);
  });

  it('rejects geoBoundaries mentioned without exact attribution line', () => {
    const files = makeValidFiles();
    files['README.md'] = '本项目使用 geoBoundaries 数据';
    const issues = checkAttributionConsistency(files);
    expect(issues.some((i) => i.message.includes('提及 geoBoundaries 但缺少确切署名行'))).toBe(
      true,
    );
  });

  it('rejects GeoBoundaries (case-insensitive) without exact attribution line', () => {
    const files = makeValidFiles();
    files['README.md'] = '本项目使用 GeoBoundaries 数据';
    const issues = checkAttributionConsistency(files);
    expect(issues.some((i) => i.message.includes('提及 geoBoundaries 但缺少确切署名行'))).toBe(
      true,
    );
  });

  it('rejects geoboundaries (lowercase) without exact attribution line', () => {
    const files = makeValidFiles();
    files['README.md'] = '本项目使用 geoboundaries 数据';
    const issues = checkAttributionConsistency(files);
    expect(issues.some((i) => i.message.includes('提及 geoBoundaries 但缺少确切署名行'))).toBe(
      true,
    );
  });

  it('rejects datasets.json with geoboundaries licence CC-BY-4.0', () => {
    const files = makeValidFiles();
    files['scripts/validate/datasets.json'] = JSON.stringify({
      'geoboundaries-chn-adm2': {
        license: 'CC-BY-4.0',
        attribution: [GEOBOUNDARIES_ATTRIBUTION],
      },
    });
    const issues = checkAttributionConsistency(files);
    expect(
      issues.some((i) => i.message.includes('geoboundaries-chn-adm2 许可证不是 PDDL-1.0')),
    ).toBe(true);
  });

  it('rejects datasets.json with missing geoboundaries-chn-adm2 entry', () => {
    const files = makeValidFiles();
    files['scripts/validate/datasets.json'] = JSON.stringify({});
    const issues = checkAttributionConsistency(files);
    expect(
      issues.some((i) => i.message.includes('geoboundaries-chn-adm2 条目缺失或不是对象')),
    ).toBe(true);
  });

  it('rejects datasets.json with non-object geoboundaries-chn-adm2 entry', () => {
    const files = makeValidFiles();
    files['scripts/validate/datasets.json'] = JSON.stringify({
      'geoboundaries-chn-adm2': 'not an object',
    });
    const issues = checkAttributionConsistency(files);
    expect(
      issues.some((i) => i.message.includes('geoboundaries-chn-adm2 条目缺失或不是对象')),
    ).toBe(true);
  });

  it('rejects datasets.json with non-object JSON root', () => {
    const files = makeValidFiles();
    files['scripts/validate/datasets.json'] = JSON.stringify([]);
    const issues = checkAttributionConsistency(files);
    expect(
      issues.some((i) => i.message.includes('geoboundaries-chn-adm2 条目缺失或不是对象')),
    ).toBe(true);
  });

  it('rejects datasets.json where attribution only appears in note', () => {
    const files = makeValidFiles();
    files['scripts/validate/datasets.json'] = JSON.stringify({
      'geoboundaries-chn-adm2': {
        license: 'PDDL-1.0',
        attribution: ['wrong attribution'],
        note: GEOBOUNDARIES_ATTRIBUTION,
      },
    });
    const issues = checkAttributionConsistency(files);
    expect(
      issues.some((i) =>
        i.message.includes('geoboundaries-chn-adm2 attribution 必须为确切单行署名'),
      ),
    ).toBe(true);
  });

  it('rejects datasets.json with wrong attribution array', () => {
    const files = makeValidFiles();
    files['scripts/validate/datasets.json'] = JSON.stringify({
      'geoboundaries-chn-adm2': {
        license: 'PDDL-1.0',
        attribution: ['wrong line 1', 'wrong line 2'],
      },
    });
    const issues = checkAttributionConsistency(files);
    expect(
      issues.some((i) =>
        i.message.includes('geoboundaries-chn-adm2 attribution 必须为确切单行署名'),
      ),
    ).toBe(true);
  });

  it('rejects LICENSE.md lacking prc-baselines PD note', () => {
    const files = makeValidFiles();
    files['public/data/core/LICENSE.md'] = '# 许可\n\n## 数据来源\n\n缺少 prc 注释\n';
    const issues = checkAttributionConsistency(files);
    expect(
      issues.some((i) => i.message.includes('LICENSE.md 缺少 prc-baselines PD 范围说明')),
    ).toBe(true);
  });

  it('rejects LICENSE.md lacking fujian-mzt-xzqh-2025 PD note', () => {
    const files = makeValidFiles();
    files['public/data/core/LICENSE.md'] = '# 许可\n\n## 数据来源\n\n缺少 fujian 注释\n';
    const issues = checkAttributionConsistency(files);
    expect(
      issues.some((i) => i.message.includes('LICENSE.md 缺少 fujian-mzt-xzqh-2025 PD 范围说明')),
    ).toBe(true);
  });

  it('rejects invalid JSON in datasets.json', () => {
    const files = makeValidFiles();
    files['scripts/validate/datasets.json'] = '{ invalid json }';
    const issues = checkAttributionConsistency(files);
    expect(issues.some((i) => i.message.includes('datasets.json 不是合法 JSON'))).toBe(true);
  });

  it('DATA.md multi-source row with geoBoundaries and CC BY in separate clauses is accepted', () => {
    const files = makeValidFiles();
    files['docs/DATA.md'] =
      `| L10 | geoBoundaries CHN ADM2 上游 | 许可按 PDDL-1.0 处理；署名为单行“${GEOBOUNDARIES_ATTRIBUTION}”（负责人 2026-10-23 决定） |\n` +
      '| core | 自建、geoBoundaries CHN ADM2（PDDL）、Maddison（CC BY 4.0） |\n';
    const issues = checkAttributionConsistency(files);
    expect(issues).toEqual([]);
  });

  it('rejects old DATA.md L10 text with CC BY attribution', () => {
    const files = makeValidFiles();
    files['docs/DATA.md'] =
      `| L10 | geoBoundaries CHN ADM2 上游 | ` +
      `署名同时写 geoBoundaries（CC BY 4.0，Runfola et al. 2020）与“原始数据：国家测绘地理信息局 1:400 万基础地理数据” |\n` +
      `${GEOBOUNDARIES_ATTRIBUTION}\n`;
    const issues = checkAttributionConsistency(files);
    expect(issues.some((i) => i.message.includes('同一子句出现 geoBoundaries 与 CC BY'))).toBe(
      true,
    );
  });

  it('rejects geoBoundaries with CC BY 3.0 IGO in a DATA.md clause', () => {
    const files = makeValidFiles();
    files['docs/DATA.md'] =
      `| L10 | geoBoundaries CHN ADM2 上游 | 许可按 PDDL-1.0 处理；署名为单行“${GEOBOUNDARIES_ATTRIBUTION}”（负责人 2026-10-23 决定） |\n` +
      'srep: geoBoundaries（CC BY 3.0 IGO）\n';
    const issues = checkAttributionConsistency(files);
    expect(issues.some((i) => i.message.includes('同一子句出现 geoBoundaries 与 CC BY'))).toBe(
      true,
    );
  });

  it('rejects DATA.md row where licence lands in next comma clause', () => {
    const files = makeValidFiles();
    files['docs/DATA.md'] =
      `| L10 | geoBoundaries CHN ADM2 上游 | 许可按 PDDL-1.0 处理；署名为单行“${GEOBOUNDARIES_ATTRIBUTION}”（负责人 2026-10-23 决定） |\n` +
      '| x | geoBoundaries 数据，许可 CC BY 4.0 |\n';
    const issues = checkAttributionConsistency(files);
    expect(issues.some((i) => i.message.includes('同一子句出现 geoBoundaries 与 CC BY'))).toBe(
      true,
    );
  });

  it('rejects DATA.md row with semicolon before CC-BY-4.0 without clause split', () => {
    const files = makeValidFiles();
    files['docs/DATA.md'] =
      `| L10 | geoBoundaries CHN ADM2 上游 | 许可按 PDDL-1.0 处理；署名为单行“${GEOBOUNDARIES_ATTRIBUTION}”（负责人 2026-10-23 决定） |\n` +
      '| x | geoBoundaries CHN ADM2；CC-BY-4.0 |\n';
    const issues = checkAttributionConsistency(files);
    expect(issues.some((i) => i.message.includes('同一子句出现 geoBoundaries 与 CC BY'))).toBe(
      true,
    );
  });

  it('accepts DATA.md row with sources separated by 、 (splitter only splits on | and 、)', () => {
    const files = makeValidFiles();
    files['docs/DATA.md'] =
      `| L10 | geoBoundaries CHN ADM2 上游 | 许可按 PDDL-1.0 处理；署名为单行“${GEOBOUNDARIES_ATTRIBUTION}”（负责人 2026-10-23 决定） |\n` +
      '| x | 自建、geoBoundaries CHN ADM2（PDDL）、Maddison（CC BY 4.0） |\n';
    const issues = checkAttributionConsistency(files);
    expect(issues).toEqual([]);
  });

  it('rejects DATA.md L10 row without PDDL-1.0', () => {
    const files = makeValidFiles();
    files['docs/DATA.md'] =
      `| L10 | geoBoundaries CHN ADM2 上游 | 署名为“${GEOBOUNDARIES_ATTRIBUTION}” |\n`;
    const issues = checkAttributionConsistency(files);
    expect(
      issues.some((i) => i.message.includes('DATA.md §13 L10 须写 PDDL-1.0 与确切署名行')),
    ).toBe(true);
    expect(issues.some((i) => i.path === 'line 1')).toBe(true);
  });

  it('rejects DATA.md without an L10 row', () => {
    const files = makeValidFiles();
    files['docs/DATA.md'] = `# DATA\n\n${GEOBOUNDARIES_ATTRIBUTION}\n`;
    const issues = checkAttributionConsistency(files);
    expect(issues.some((i) => i.message === 'DATA.md 缺少 §13 L10 行')).toBe(true);
    expect(issues.some((i) => i.path === '$')).toBe(true);
  });

  it('ATTRIBUTION_FILES includes docs/DATA.md', () => {
    expect(ATTRIBUTION_FILES).toContain('docs/DATA.md');
  });

  it('readAttributionFiles returns missing files as empty strings when VALIDATE_ROOT not set', () => {
    const tmpDir = '/nonexistent/path/for/test';
    const files = readAttributionFiles(tmpDir);
    for (const relPath of ATTRIBUTION_FILES) {
      expect(files[relPath]).toBe('');
    }
  });

  it('readAttributionFiles skips missing files when VALIDATE_ROOT is set', () => {
    const tmpDir = '/nonexistent/path/for/test';
    const files = readAttributionFiles(tmpDir, { VALIDATE_ROOT: '1' });
    for (const relPath of ATTRIBUTION_FILES) {
      expect(files).not.toHaveProperty(relPath);
    }
  });

  it('real repo files pass', async () => {
    const { readFileSync } = await import('node:fs');
    const { ROOT_DIR } = await import('../../scripts/lib/io');

    const files: Record<string, string> = {};
    for (const relPath of ATTRIBUTION_FILES) {
      const absPath = resolve(ROOT_DIR, relPath);
      files[relPath] = readFileSync(absPath, 'utf8');
    }
    const issues = checkAttributionConsistency(files);
    expect(issues).toEqual([]);
  });
});
