import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PACKAGE_LICENSE } from '../../schema/enums';
import {
  ATTRIBUTION_DOCS,
  checkAttributionLicenses,
  checkReadmeLicenses,
  parseAttributionLicenses,
  parseReadmeLicenses,
} from '../../scripts/validate/readme-licenses';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const readme = readFileSync(resolve(repo, 'README.md'), 'utf8');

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
