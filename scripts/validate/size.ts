import { existsSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR, walkFiles } from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';

export interface SizeOptions {
  maxTotalMB?: number;
  maxFileMB?: number;
}

const MB = 1024 * 1024;

export function checkSize(distDir: string, options: SizeOptions = {}): Issue[] {
  const { maxTotalMB = 450, maxFileMB = 100 } = options;
  const issues: Issue[] = [];
  if (!existsSync(distDir) || !statSync(distDir).isDirectory()) return issues;

  const files = walkFiles(distDir);
  let totalBytes = 0;

  for (const filePath of files) {
    const size = statSync(filePath).size;
    totalBytes += size;
    if (size > maxFileMB * MB) {
      issues.push({
        level: 'error',
        file: relative(distDir, filePath),
        path: '$',
        message: `单文件 ${(size / MB).toFixed(2)} MB 超过上限 ${maxFileMB} MB`,
      });
    }
  }

  if (totalBytes > maxTotalMB * MB) {
    issues.push({
      level: 'error',
      file: distDir,
      path: '$',
      message: `dist 总量 ${(totalBytes / MB).toFixed(2)} MB 超过上限 ${maxTotalMB} MB`,
    });
  }

  return issues;
}

export function main(): void {
  const distDir = join(ROOT_DIR, 'dist');
  if (!existsSync(distDir) || !statSync(distDir).isDirectory()) {
    console.log('size: dist/ 不存在，跳过');
    return;
  }
  const issues = checkSize(distDir);
  reportIssues('size', issues);
}

if (isMain(import.meta.url)) main();
