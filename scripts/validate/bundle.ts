/**
 * DESIGN §15.4 性能预算门禁（M6 6.5）：
 * 1. 首屏入口 JS（含静态 imports 传递闭包）gzip 总大小 ≤ 400 KB；
 * 2. 首屏初始加载数据（gzip 传输体积）≤ 1 MB。
 *
 * 口径透明可复现：
 * - JS 入口通过 Vite build.manifest (dist/.vite/manifest.json) 解析 isEntry=true 的入口文件
 *   及其静态 imports（不含按需 dynamicImports）传递闭包，逐 chunk 计算 raw 与 gzip(level=9) 字节。
 * - 首屏数据统计应用启动即发起的初始 JSON 资产，同时输出 raw 与 gzip 字节明细。
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { ROOT_DIR } from '../lib/io';

export const MAX_INITIAL_JS_GZIP_BYTES = 400 * 1024; // 400 KB
export const SOFT_WARN_INITIAL_JS_GZIP_BYTES = 80 * 1024; // 80 KB 软告警线（TR-237 P2-1）
export const MAX_INITIAL_DATA_GZIP_BYTES = 1024 * 1024; // 1 MB

export const INITIAL_DATA_FILES: readonly string[] = [
  'data/eras/eras.json',
  'data/admin/unit-index.json',
  'data/core/territory-hand.json',
  'data/core/stories.json',
  'data/core/lessons.json',
  'build-info.json',
];

export interface ViteManifestEntry {
  file: string;
  src?: string;
  isEntry?: boolean;
  imports?: string[];
  dynamicImports?: string[];
  css?: string[];
}

export type ViteManifest = Record<string, ViteManifestEntry>;

export interface AssetSizeItem {
  file: string;
  rawBytes: number;
  gzipBytes: number;
}

export interface BundleBudgetReport {
  ok: boolean;
  jsChunks: AssetSizeItem[];
  totalJsRawBytes: number;
  totalJsGzipBytes: number;
  maxJsGzipBytes: number;
  softWarnJsGzipBytes: number;
  dataFiles: AssetSizeItem[];
  totalDataRawBytes: number;
  totalDataGzipBytes: number;
  maxDataGzipBytes: number;
  warnings: string[];
  errors: string[];
}

/**
 * 从 Vite manifest 提取所有首屏静态入口 JS 文件（不含 dynamicImports）。
 */
export function collectInitialEntryJsFiles(manifest: ViteManifest): string[] {
  const queue: string[] = [];
  const visitedKeys = new Set<string>();
  const jsFiles = new Set<string>();

  for (const [key, entry] of Object.entries(manifest)) {
    if (entry.isEntry) {
      queue.push(key);
    }
  }

  while (queue.length > 0) {
    const key = queue.shift()!;
    if (visitedKeys.has(key)) continue;
    visitedKeys.add(key);
    const entry = manifest[key];
    if (!entry) continue;
    if (entry.file && /\.(?:m?js)$/.test(entry.file)) {
      jsFiles.add(entry.file);
    }
    if (Array.isArray(entry.imports)) {
      for (const dep of entry.imports) {
        if (!visitedKeys.has(dep)) queue.push(dep);
      }
    }
  }

  return Array.from(jsFiles).sort((a, b) => a.localeCompare(b));
}

/**
 * 纯函数性能预算校验，供单测与 CLI 复用。
 */
export function evaluateBundleBudget(input: {
  jsChunks: readonly AssetSizeItem[];
  dataFiles: readonly AssetSizeItem[];
  maxJsGzipBytes?: number;
  softWarnJsGzipBytes?: number;
  maxDataGzipBytes?: number;
}): BundleBudgetReport {
  const maxJsGzipBytes = input.maxJsGzipBytes ?? MAX_INITIAL_JS_GZIP_BYTES;
  const softWarnJsGzipBytes = input.softWarnJsGzipBytes ?? SOFT_WARN_INITIAL_JS_GZIP_BYTES;
  const maxDataGzipBytes = input.maxDataGzipBytes ?? MAX_INITIAL_DATA_GZIP_BYTES;
  const warnings: string[] = [];
  const errors: string[] = [];

  if (input.jsChunks.length === 0) {
    errors.push('未找到任何首屏入口 JS chunk，请确认已开启 Vite build.manifest 并完成构建。');
  }

  const totalJsRawBytes = input.jsChunks.reduce((sum, item) => sum + item.rawBytes, 0);
  const totalJsGzipBytes = input.jsChunks.reduce((sum, item) => sum + item.gzipBytes, 0);
  const totalDataRawBytes = input.dataFiles.reduce((sum, item) => sum + item.rawBytes, 0);
  const totalDataGzipBytes = input.dataFiles.reduce((sum, item) => sum + item.gzipBytes, 0);

  if (totalJsGzipBytes > maxJsGzipBytes) {
    errors.push(
      `首屏入口 JS gzip 超出预算：${(totalJsGzipBytes / 1024).toFixed(2)} KB > ${(maxJsGzipBytes / 1024).toFixed(0)} KB`,
    );
  } else if (totalJsGzipBytes > softWarnJsGzipBytes) {
    warnings.push(
      `首屏入口 JS gzip 超过软告警线：${(totalJsGzipBytes / 1024).toFixed(2)} KB > ${(softWarnJsGzipBytes / 1024).toFixed(0)} KB（硬上限 ${(maxJsGzipBytes / 1024).toFixed(0)} KB）`,
    );
  }

  if (totalDataGzipBytes > maxDataGzipBytes) {
    errors.push(
      `首屏初始数据 gzip 超出预算：${(totalDataGzipBytes / 1024).toFixed(2)} KB > ${(maxDataGzipBytes / 1024).toFixed(0)} KB`,
    );
  }

  return {
    ok: errors.length === 0,
    jsChunks: [...input.jsChunks],
    totalJsRawBytes,
    totalJsGzipBytes,
    maxJsGzipBytes,
    softWarnJsGzipBytes,
    dataFiles: [...input.dataFiles],
    totalDataRawBytes,
    totalDataGzipBytes,
    maxDataGzipBytes,
    warnings,
    errors,
  };
}

function measureFile(absPath: string, label: string): AssetSizeItem {
  const buf = readFileSync(absPath);
  const gz = gzipSync(buf, { level: 9 });
  return { file: label, rawBytes: buf.length, gzipBytes: gz.length };
}

export function validateDistBundle(distDir: string): BundleBudgetReport {
  const manifestPath = resolve(distDir, '.vite/manifest.json');
  if (!existsSync(manifestPath)) {
    return evaluateBundleBudget({
      jsChunks: [],
      dataFiles: [],
    });
  }

  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as ViteManifest;
  const entryJsFiles = collectInitialEntryJsFiles(manifest);
  const jsChunks: AssetSizeItem[] = entryJsFiles.map((rel) =>
    measureFile(resolve(distDir, rel), rel),
  );

  const missingData: string[] = [];
  const dataFiles: AssetSizeItem[] = [];
  for (const rel of INITIAL_DATA_FILES) {
    const abs = resolve(distDir, rel);
    if (!existsSync(abs)) {
      missingData.push(rel);
    } else {
      dataFiles.push(measureFile(abs, rel));
    }
  }

  const report = evaluateBundleBudget({ jsChunks, dataFiles });
  if (missingData.length > 0) {
    report.errors.push(`缺少首屏初始数据文件：${missingData.join(', ')}`);
    report.ok = false;
  }
  return report;
}

function formatKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(2)} KB`;
}

function parseBundleDistDir(argv: string[], defaultRoot: string = ROOT_DIR): string {
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]!;
    const [name, inline] = arg.includes('=') ? arg.split(/=(.*)/s, 2) : [arg, undefined];
    if (name === '--dist-dir' || name === '--dir') {
      const raw = inline ?? argv[index + 1];
      if (raw && raw.trim() !== '') return resolve(defaultRoot, raw);
    } else if (!arg.startsWith('-')) {
      return resolve(defaultRoot, arg);
    }
  }
  return resolve(defaultRoot, 'dist');
}

function runCli(): void {
  const distDir = parseBundleDistDir(process.argv.slice(2), ROOT_DIR);
  const report = validateDistBundle(distDir);

  console.log('=== DESIGN §15.4 性能预算校验 ===');
  console.log('首屏入口 JS chunk 明细（静态依赖闭包）：');
  for (const chunk of report.jsChunks) {
    console.log(
      `  - ${chunk.file}: raw ${formatKb(chunk.rawBytes)} | gzip ${formatKb(chunk.gzipBytes)}`,
    );
  }
  console.log(
    `首屏 JS 合计：raw ${formatKb(report.totalJsRawBytes)} | gzip ${formatKb(report.totalJsGzipBytes)}（上限 ${formatKb(report.maxJsGzipBytes)}）`,
  );

  console.log('\n首屏初始数据明细：');
  for (const item of report.dataFiles) {
    console.log(
      `  - ${item.file}: raw ${formatKb(item.rawBytes)} | gzip ${formatKb(item.gzipBytes)}`,
    );
  }
  console.log(
    `首屏数据合计：raw ${formatKb(report.totalDataRawBytes)} | gzip ${formatKb(report.totalDataGzipBytes)}（上限 ${formatKb(report.maxDataGzipBytes)}）`,
  );

  for (const warn of report.warnings) {
    console.warn(`[WARN] ${warn}`);
  }

  if (!report.ok) {
    for (const err of report.errors) {
      console.error(`[FAIL] ${err}`);
    }
    process.exit(1);
  }
  console.log('\n[PASS] 性能预算校验全部通过。');
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  runCli();
}
