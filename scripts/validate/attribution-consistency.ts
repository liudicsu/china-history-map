import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';
import { PRC_BASELINES_NOTE, FUJIAN_XZQH_NOTE, GEOBOUNDARIES_ATTRIBUTION } from '../lib/basemap';

const REQUIRED_ATTRIBUTION = GEOBOUNDARIES_ATTRIBUTION;

/**
 * Files to check for attribution consistency.
 * DATA.md is included; its tables put several sources on one line, so DATA.md uses a clause-scoped
 * CC BY check (see the DATA.md branch below).
 */
export const ATTRIBUTION_FILES = [
  'README.md',
  'public/data/core/LICENSE.md',
  'src/lib/attribution.ts',
  'scripts/validate/datasets.json',
  'public/data/ATTRIBUTION.md',
  'docs/DATA_LICENSES.md',
  'docs/DATA.md',
] as const;

const CC_BY_INLINE = /CC\s*[-\s]?BY(?!\s*[-\s]\s*(?:NC|SA|ND)\b)/i;

export function checkAttributionConsistency(files: Record<string, string>): Issue[] {
  const issues: Issue[] = [];

  for (const [filePath, content] of Object.entries(files)) {
    const lines = content.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineNum = i + 1;

      const lowerLine = line.toLowerCase();
      if (filePath === 'docs/DATA.md') {
        for (const clause of line.split(/[|、]/)) {
          if (
            clause.toLowerCase().includes('geoboundaries') &&
            CC_BY_INLINE.test(clause)
          ) {
            issues.push({
              level: 'error',
              file: filePath,
              path: `line ${lineNum}`,
              message: '同一子句出现 geoBoundaries 与 CC BY',
            });
          }
        }
      } else if (
        lowerLine.includes('geoboundaries') &&
        CC_BY_INLINE.test(line)
      ) {
        issues.push({
          level: 'error',
          file: filePath,
          path: `line ${lineNum}`,
          message: '同一行出现 geoBoundaries 与 CC BY',
        });
      }
    }

    if (filePath === 'docs/DATA.md') {
      const l10Index = lines.findIndex((line) => line.startsWith('| L10 '));
      if (l10Index === -1) {
        issues.push({
          level: 'error',
          file: filePath,
          path: '$',
          message: 'DATA.md 缺少 §13 L10 行',
        });
      } else if (
        !lines[l10Index].includes('PDDL-1.0') ||
        !lines[l10Index].includes(REQUIRED_ATTRIBUTION)
      ) {
        issues.push({
          level: 'error',
          file: filePath,
          path: `line ${l10Index + 1}`,
          message: 'DATA.md §13 L10 须写 PDDL-1.0 与确切署名行',
        });
      }
    }

    const lowerContent = content.toLowerCase();
    if (lowerContent.includes('geoboundaries') && !content.includes(REQUIRED_ATTRIBUTION)) {
      issues.push({
        level: 'error',
        file: filePath,
        path: '$',
        message: '提及 geoBoundaries 但缺少确切署名行',
      });
    }
  }

  const datasetsJson = files['scripts/validate/datasets.json'];
  if (datasetsJson) {
    try {
      const parsed = JSON.parse(datasetsJson);
      if (!parsed || typeof parsed !== 'object') {
        issues.push({
          level: 'error',
          file: 'scripts/validate/datasets.json',
          path: '$',
          message: 'geoboundaries-chn-adm2 条目缺失或不是对象',
        });
      } else {
        const gbEntry = parsed['geoboundaries-chn-adm2'];
        if (!gbEntry || typeof gbEntry !== 'object') {
          issues.push({
            level: 'error',
            file: 'scripts/validate/datasets.json',
            path: '$.geoboundaries-chn-adm2',
            message: 'geoboundaries-chn-adm2 条目缺失或不是对象',
          });
        } else {
          if (gbEntry.license !== 'PDDL-1.0') {
            issues.push({
              level: 'error',
              file: 'scripts/validate/datasets.json',
              path: '$.geoboundaries-chn-adm2.license',
              message: `geoboundaries-chn-adm2 许可证不是 PDDL-1.0（实际为 ${JSON.stringify(gbEntry.license)}）`,
            });
          }
          const attribution = gbEntry.attribution;
          if (
            !Array.isArray(attribution) ||
            attribution.length !== 1 ||
            attribution[0] !== REQUIRED_ATTRIBUTION
          ) {
            issues.push({
              level: 'error',
              file: 'scripts/validate/datasets.json',
              path: '$.geoboundaries-chn-adm2.attribution',
              message: 'geoboundaries-chn-adm2 attribution 必须为确切单行署名',
            });
          }
        }
      }
    } catch {
      issues.push({
        level: 'error',
        file: 'scripts/validate/datasets.json',
        path: '$',
        message: 'datasets.json 不是合法 JSON',
      });
    }
  }

  const licenseMd = files['public/data/core/LICENSE.md'];
  if (licenseMd) {
    if (!licenseMd.includes(PRC_BASELINES_NOTE)) {
      issues.push({
        level: 'error',
        file: 'public/data/core/LICENSE.md',
        path: '$.数据来源',
        message: 'LICENSE.md 缺少 prc-baselines PD 范围说明',
      });
    }
    if (!licenseMd.includes(FUJIAN_XZQH_NOTE)) {
      issues.push({
        level: 'error',
        file: 'public/data/core/LICENSE.md',
        path: '$.数据来源',
        message: 'LICENSE.md 缺少 fujian-mzt-xzqh-2025 PD 范围说明',
      });
    }
  }

  return issues;
}

export function readAttributionFiles(
  rootDir: string,
  env: NodeJS.ProcessEnv = process.env,
): Record<string, string> {
  const result: Record<string, string> = {};
  const missingFiles: string[] = [];
  for (const relPath of ATTRIBUTION_FILES) {
    const absPath = resolve(rootDir, relPath);
    if (!existsSync(absPath)) {
      if (env.VALIDATE_ROOT) {
        continue;
      }
      missingFiles.push(relPath);
    } else {
      result[relPath] = readFileSync(absPath, 'utf8');
    }
  }
  if (missingFiles.length > 0) {
    for (const relPath of missingFiles) {
      result[relPath] = '';
    }
  }
  return result;
}

export async function main(): Promise<void> {
  const rootDir = process.env.VALIDATE_ROOT ? resolve(process.env.VALIDATE_ROOT) : ROOT_DIR;
  let files: Record<string, string>;
  try {
    files = readAttributionFiles(rootDir);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    reportIssues('attribution-consistency', [{ level: 'error', file: 'N/A', path: '$', message }]);
    return;
  }
  const issues = checkAttributionConsistency(files);
  reportIssues('attribution-consistency', issues);
}

if (isMain(import.meta.url)) void main();
