/**
 * JSON/YAML 重复键门禁（TR-18）：scripts/validate/datasets.json 与 data-src 下全部
 * .json/.geojson/.yaml/.yml（字节锁定的存档目录除外，见 ARCHIVE_DIRS）不得在同一对象里
 * 重复同名键——解析器静默取最后一个，前一份内容会无声失效。
 */
import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { isMain } from '../lib/cli';
import { findDuplicateKeys } from '../lib/duplicate-keys';
import { ROOT_DIR, displayPath, isArchivePath, walkFiles } from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';

const CONFIG_EXTENSIONS = new Set(['.json', '.geojson', '.yaml', '.yml']);
export const DATASETS_FILE = join('scripts', 'validate', 'datasets.json');

/** 需要检查的文件（绝对路径，已排序）。 */
export function duplicateKeyTargets(root: string = ROOT_DIR): string[] {
  const dataSrc = walkFiles(join(root, 'data-src')).filter(
    (file) => CONFIG_EXTENSIONS.has(extname(file).toLowerCase()) && !isArchivePath(file, root),
  );
  return [join(root, DATASETS_FILE), ...dataSrc];
}

/** 逐文件检测重复键；读不到或解析失败也记 error。 */
export function checkDuplicateKeys(files: string[], root: string = ROOT_DIR): Issue[] {
  const issues: Issue[] = [];
  for (const file of files) {
    const shown = displayPath(file, root);
    let text: string;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      issues.push({ level: 'error', file: shown, path: '$', message: '读取失败' });
      continue;
    }
    try {
      for (const duplicate of findDuplicateKeys(text, file)) {
        const first =
          duplicate.firstLine === undefined ? '' : `，首次在 line ${duplicate.firstLine}`;
        issues.push({
          level: 'error',
          file: shown,
          path: `${duplicate.path} line ${duplicate.line}`,
          message: `重复键 "${duplicate.key}"${first}（解析器只保留最后一个，前面的内容无声失效）`,
        });
      }
    } catch (error) {
      issues.push({
        level: 'error',
        file: shown,
        path: '$',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return issues;
}

export function main(): void {
  reportIssues('duplicate-keys', checkDuplicateKeys(duplicateKeyTargets()));
}

if (isMain(import.meta.url)) main();
