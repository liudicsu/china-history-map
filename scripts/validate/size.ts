import { existsSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR, walkFiles } from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';

export interface SizeOptions {
  maxTotalMB?: number;
  maxFileMB?: number;
  warnFileMB?: number;
}

export interface DirSizeBreakdown {
  dir: string;
  bytes: number;
  files: number;
  ratio: number;
}

export interface SizeSummary {
  totalBytes: number;
  fileCount: number;
  maxFile: { file: string; bytes: number } | null;
  byDir: DirSizeBreakdown[];
}

export interface SizeArgs {
  dir: string;
  explicitDir: boolean;
  issue?: Issue;
}

const MB = 1024 * 1024;

export function parseSizeArgs(
  argv: string[],
  defaultDir: string = join(ROOT_DIR, 'dist'),
): SizeArgs {
  let dir = defaultDir;
  let explicitDir = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const [name, inline] = arg.includes('=') ? arg.split(/=(.*)/s, 2) : [arg, undefined];
    if (name !== '--dir' && name !== '--dist-dir') continue;

    const raw = inline ?? argv[index + 1];
    if (inline === undefined) index += 1;
    if (raw === undefined || raw.trim() === '') {
      return {
        dir,
        explicitDir: true,
        issue: {
          level: 'error',
          file: 'scripts/validate/size.ts',
          path: '$',
          message: '--dir 需要一个目录路径参数',
        },
      };
    }
    dir = resolve(raw);
    explicitDir = true;
  }

  return { dir, explicitDir };
}

export function summarizeSize(distDir: string): SizeSummary {
  if (!existsSync(distDir) || !statSync(distDir).isDirectory()) {
    return { totalBytes: 0, fileCount: 0, maxFile: null, byDir: [] };
  }

  const files = walkFiles(distDir);
  let totalBytes = 0;
  let maxFile: { file: string; bytes: number } | null = null;
  const buckets = new Map<string, { bytes: number; files: number }>();

  for (const filePath of files) {
    const size = statSync(filePath).size;
    const rel = relative(distDir, filePath);
    totalBytes += size;
    if (!maxFile || size > maxFile.bytes) {
      maxFile = { file: rel, bytes: size };
    }
    const parts = rel.split(sep);
    const topDir = parts.length > 1 ? `${parts[0]}/` : '(root)';
    const bucket = buckets.get(topDir) ?? { bytes: 0, files: 0 };
    bucket.bytes += size;
    bucket.files += 1;
    buckets.set(topDir, bucket);
  }

  const byDir: DirSizeBreakdown[] = [...buckets.entries()]
    .map(([dir, info]) => ({
      dir,
      bytes: info.bytes,
      files: info.files,
      ratio: totalBytes > 0 ? info.bytes / totalBytes : 0,
    }))
    .sort((a, b) => b.bytes - a.bytes || a.dir.localeCompare(b.dir));

  return {
    totalBytes,
    fileCount: files.length,
    maxFile,
    byDir,
  };
}

export function checkSize(distDir: string, options: SizeOptions = {}): Issue[] {
  const { maxTotalMB = 450, maxFileMB = 100, warnFileMB = 95 } = options;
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
    } else if (size >= warnFileMB * MB) {
      issues.push({
        level: 'warn',
        file: relative(distDir, filePath),
        path: '$',
        message: `单文件 ${(size / MB).toFixed(2)} MiB 已达预警阈值 ${warnFileMB} MiB，接近 GitHub ${maxFileMB} MiB 硬上限，请预留余量`,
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
  const args = parseSizeArgs(process.argv.slice(2));
  if (args.issue) {
    reportIssues('size', [args.issue]);
    return;
  }

  const distDir = args.dir;
  if (!existsSync(distDir) || !statSync(distDir).isDirectory()) {
    if (args.explicitDir) {
      reportIssues('size', [
        {
          level: 'error',
          file: distDir,
          path: '$',
          message: `指定目录不存在或不是目录：${distDir}`,
        },
      ]);
      return;
    }
    console.log('size: dist/ 不存在，跳过');
    return;
  }

  const summary = summarizeSize(distDir);
  console.log(
    `size: ${(summary.totalBytes / MB).toFixed(2)} MB (${summary.totalBytes} B, ${summary.fileCount} files)`,
  );
  if (summary.maxFile) {
    console.log(
      `  largest: ${summary.maxFile.file} (${(summary.maxFile.bytes / MB).toFixed(2)} MB)`,
    );
  }
  for (const entry of summary.byDir) {
    console.log(
      `  ${entry.dir.padEnd(14)} ${(entry.bytes / MB).toFixed(2).padStart(7)} MB (${(entry.ratio * 100).toFixed(2).padStart(6)}%, ${entry.files} files)`,
    );
  }

  const issues = checkSize(distDir);
  reportIssues('size', issues);
}

if (isMain(import.meta.url)) main();
