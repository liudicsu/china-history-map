import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PACKAGE_LICENSE } from '../../schema/enums';
import { checkReadmeLicenses, parseReadmeLicenses } from '../../scripts/validate/readme-licenses';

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
});
