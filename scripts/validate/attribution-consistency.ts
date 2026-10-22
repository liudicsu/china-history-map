import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';
import { PRC_BASELINES_NOTE, FUJIAN_XZQH_NOTE, GEOBOUNDARIES_ATTRIBUTION } from '../lib/basemap';

const REQUIRED_ATTRIBUTION = GEOBOUNDARIES_ATTRIBUTION;

/**
 * Files to check for attribution consistency.
 * DATA.md is excluded because its tables put several sources on one line (false positives)
 * and its L10 row is owned by the lead (doc conflict recorded in the PR).
 */
export const ATTRIBUTION_FILES = [
  'README.md',
  'public/data/core/LICENSE.md',
  'src/lib/attribution.ts',
  'scripts/validate/datasets.json',
  'public/data/ATTRIBUTION.md',
  'docs/DATA_LICENSES.md',
] as const;

export function checkAttributionConsistency(files: Record<string, string>): Issue[] {
  const issues: Issue[] = [];

  for (const [filePath, content] of Object.entries(files)) {
    const lines = content.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineNum = i + 1;

      const lowerLine = line.toLowerCase();
      if (
        lowerLine.includes('geoboundaries') &&
        /CC\s*[-\s]?BY(?!\s*[-\s]\s*(?:NC|SA|ND)\b)/i.test(line)
      ) {
        issues.push({
          level: 'error',
          file: filePath,
          path: `line ${lineNum}`,
          message: '同一行出现 geoBoundaries 与 CC BY',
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
