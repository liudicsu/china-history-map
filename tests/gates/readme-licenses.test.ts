import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { PACKAGE_LICENSE } from '../../schema/enums';
import {
  ATTRIBUTION_DOCS,
  checkAttributionLicenses,
  checkAttributionNoEmptyPlaceholders,
  checkReadmeLicenses,
  nonEmptySourcePackages,
  parseAttributionLicenses,
  parseReadmeLicenses,
  sourcesJsonHasEntries,
} from '../../scripts/validate/readme-licenses';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const readme = readFileSync(resolve(repo, 'README.md'), 'utf8');
const temporaryRoots: string[] = [];

afterEach(() => {
  for (const dir of temporaryRoots.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('README package licences match schema/enums.ts', () => {
  it('@m1 every package licence statement in README matches PACKAGE_LICENSE', () => {
    expect(checkReadmeLicenses(readme)).toEqual([]);
  });

  it('@m1 README states the eras licence as CC BY-SA 4.0', () => {
    const eras = parseReadmeLicenses(readme).find((line) => line.pkg === 'eras');
    expect(eras?.spdx).toBe(PACKAGE_LICENSE.eras);
  });

  it('@m1 rejects README saying CC BY-SA 3.0 for eras', () => {
    const bad = readme.replace(/(`eras`：)CC BY-SA 4\.0/u, '$1CC BY-SA 3.0');
    expect(bad).not.toBe(readme);
    const issues = checkReadmeLicenses(bad);
    expect(issues.map((issue) => issue.message).join('\n')).toMatch(/eras.*CC BY-SA 3\.0/u);
  });

  it('@m1 rejects unknown packages and a missing licence section', () => {
    expect(checkReadmeLicenses('## 许可\n\n- `nope`：CC0 1.0\n')).toHaveLength(1);
    expect(checkReadmeLicenses('# 无许可\n')).toHaveLength(1);
  });

  for (const doc of ATTRIBUTION_DOCS) {
    it(`@m1 ${doc} lists every package with its schema/enums.ts licence`, () => {
      const markdown = readFileSync(resolve(repo, doc), 'utf8');
      expect(checkAttributionLicenses(markdown, doc)).toEqual([]);
    });
  }

  it('@m1 README and the attribution docs agree on every package README lists', () => {
    const table = parseAttributionLicenses(
      readFileSync(resolve(repo, 'public/data/ATTRIBUTION.md'), 'utf8'),
    );
    for (const line of parseReadmeLicenses(readme)) {
      expect(table.get(line.pkg), line.pkg).toBe(line.spdx);
    }
  });

  it('@m1 rejects an attribution doc that drifted from schema/enums.ts', () => {
    const markdown = readFileSync(resolve(repo, 'public/data/ATTRIBUTION.md'), 'utf8');
    const bad = markdown.replace('| `eras` | CC-BY-SA-4.0 |', '| `eras` | CC-BY-SA-3.0 |');
    expect(bad).not.toBe(markdown);
    expect(
      checkAttributionLicenses(bad, 'x.md')
        .map((issue) => issue.message)
        .join('\n'),
    ).toMatch(/eras.*CC-BY-SA-3\.0/);
  });
});

describe('attribution docs forbid （尚无数据） when SOURCES.json is non-empty (TR-196 P0-2)', () => {
  it('passes for every non-empty package in the repo attribution docs', () => {
    const nonEmpty = nonEmptySourcePackages(repo);
    expect(nonEmpty).toContain('dem');
    for (const doc of ATTRIBUTION_DOCS) {
      const markdown = readFileSync(resolve(repo, doc), 'utf8');
      expect(checkAttributionNoEmptyPlaceholders(markdown, nonEmpty, doc)).toEqual([]);
    }
  });

  it('allows （尚无数据） when the package has no SOURCES.json', () => {
    const markdown = '## `econ-sa` — CC-BY-SA-4.0\n\n（尚无数据）\n';
    expect(
      checkAttributionNoEmptyPlaceholders(markdown, ['dem'], 'docs/DATA_LICENSES.md'),
    ).toHaveLength(1);
    expect(checkAttributionNoEmptyPlaceholders(markdown, [], 'docs/DATA_LICENSES.md')).toEqual([]);
  });

  it('rejects （尚无数据） for any package with non-empty array or object SOURCES.json', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'chm-readme-licenses-'));
    temporaryRoots.push(tmp);

    mkdirSync(join(tmp, 'public', 'data', 'core'), { recursive: true });
    writeFileSync(
      join(tmp, 'public', 'data', 'core', 'SOURCES.json'),
      JSON.stringify([{ file: 'core/a.json', sources: [{ id: 'chgis-v6', license: 'PD' }] }]),
    );

    mkdirSync(join(tmp, 'public', 'data', 'osm'), { recursive: true });
    writeFileSync(
      join(tmp, 'public', 'data', 'osm', 'SOURCES.json'),
      JSON.stringify({
        package: 'osm',
        license: 'ODbL-1.0',
        sources: [{ id: 'osm', license: 'ODbL-1.0' }],
      }),
    );

    mkdirSync(join(tmp, 'public', 'data', 'econ-sa'), { recursive: true });
    writeFileSync(join(tmp, 'public', 'data', 'econ-sa', 'SOURCES.json'), JSON.stringify([]));

    const nonEmpty = nonEmptySourcePackages(tmp);
    expect(nonEmpty).toEqual(['core', 'osm']);
    expect(sourcesJsonHasEntries([])).toBe(false);
    expect(sourcesJsonHasEntries({ sources: [] })).toBe(false);

    const badDoc = [
      '## `core` — CC-BY-NC-4.0',
      '',
      '（尚无数据）',
      '',
      '## `osm` — ODbL-1.0',
      '',
      '（尚无数据）',
      '',
      '## `econ-sa` — CC-BY-SA-4.0',
      '',
      '（尚无数据）',
      '',
    ].join('\n');

    const issues = checkAttributionNoEmptyPlaceholders(badDoc, nonEmpty, 'docs/DATA_LICENSES.md');
    expect(issues).toHaveLength(2);
    expect(issues.map((i) => i.message).join('\n')).toMatch(/core/);
    expect(issues.map((i) => i.message).join('\n')).toMatch(/osm/);
  });
});
