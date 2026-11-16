/** TR108: existing generated data only; never fetch or rebuild a data package. */
import { spawnSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { isMain } from './lib/cli';

// Required browser inputs: style.ts, territory.ts and learn/load.ts.
// hand-piece-clip.ts deliberately falls back to {}; its optional file is not built by regimes.
// Eras and source/license manifests are not fetched by the current app shell.
export const PREVIEW_ARTIFACTS = [
  { path: 'public/data/core/basemap.pmtiles', builder: 'basemap' },
  { path: 'public/data/core/territory-hand.pmtiles', builder: 'regimes' },
  { path: 'public/data/core/territory-hand.json', builder: 'regimes' },
  { path: 'public/data/core/lessons.json', builder: 'lessons' },
] as const;

export interface PreviewOptions {
  port: number;
  outDir: string;
}
export interface PreviewCommand {
  phase: 'build' | 'preview';
  args: string[];
}
export interface PreviewServices {
  run(command: PreviewCommand): number;
  log(message: string): void;
  error(message: string): void;
}

export function parsePreviewOptions(args: string[]): PreviewOptions {
  const result = { port: 4173, outDir: 'dist' };
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (flag !== '--port' && flag !== '--outDir')
      throw new Error(`不支持参数：${flag}；仅支持 --port <端口> / --outDir <目录>`);
    const value = args[++i];
    if (!value || value.startsWith('--')) throw new Error(`${flag} 缺少值`);
    if (flag === '--port') {
      const port = Number(value);
      if (!/^\d+$/.test(value) || !Number.isInteger(port) || port < 1 || port > 65535)
        throw new Error(`无效端口：${value}`);
      result.port = port;
    } else result.outDir = value;
  }
  return result;
}

export function previewArtifactIssues(root: string): string[] {
  const issues: string[] = [];
  for (const artifact of PREVIEW_ARTIFACTS) {
    const file = join(root, artifact.path);
    let problem: string | undefined;
    try {
      const stat = statSync(file);
      if (!stat.isFile() || stat.size === 0) problem = '需要非空常规文件';
      else if (file.endsWith('.json')) {
        const raw: unknown = JSON.parse(readFileSync(file, 'utf8'));
        if (typeof raw !== 'object' || raw === null || Array.isArray(raw))
          problem = '需要 JSON 对象';
        else if (artifact.builder === 'lessons') {
          const lessons = (raw as { lessons?: unknown }).lessons;
          if (!Array.isArray(lessons) || lessons.length === 0)
            problem = 'lessons 必须为非空数组，不能启动空课程菜单';
        } else if (
          artifact.path.endsWith('territory-hand.json') &&
          (raw as { schema?: unknown }).schema !== 'territory-hand/1'
        )
          problem = '需要 schema territory-hand/1';
      }
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error);
    }
    if (problem)
      issues.push(
        `${artifact.path}: ${problem}\n  生成：BUILD_KIND=release npm run data:build -- --only=${artifact.builder}`,
      );
  }
  return issues;
}

export function runLocalPreview(
  root: string,
  options: PreviewOptions,
  services?: PreviewServices,
): number {
  const io: PreviewServices = services ?? {
    run: (command) => {
      const result = spawnSync(
        process.execPath,
        [join(root, 'node_modules/vite/bin/vite.js'), ...command.args],
        {
          cwd: root,
          env: { ...process.env, BUILD_KIND: 'release' },
          stdio: 'inherit',
        },
      );
      if (result.error) console.error(result.error.message);
      return result.status ?? 1;
    },
    log: (message) => console.log(message),
    error: (message) => console.error(message),
  };
  const issues = previewArtifactIssues(root);
  if (issues.length > 0) {
    io.error(
      `[local:preview] 缺失或无效的预构建产物；未启动构建/预览：\n${issues.map((issue) => `- ${issue}`).join('\n')}\n首次无原始缓存时，先准备 Node 24 / npm ci / bash scripts/setup-tools.sh，再联网执行 BUILD_KIND=release npm run data:fetch；缓存齐备后执行上述生成命令。此入口不会自动下载或构建数据。`,
    );
    return 1;
  }
  // Explicit two-command allowlist, no npm task or shell evaluation.
  const commands: PreviewCommand[] = [
    { phase: 'build', args: ['build', '--outDir', resolve(root, options.outDir)] },
    {
      phase: 'preview',
      args: [
        'preview',
        '--outDir',
        resolve(root, options.outDir),
        '--host',
        '127.0.0.1',
        '--port',
        String(options.port),
        '--strictPort',
      ],
    },
  ];
  io.log(
    `[local:preview] ${PREVIEW_ARTIFACTS.length} 个必需产物就绪；仅 release 前端构建 + 本地 HTTP；不执行 data:fetch / data:build。`,
  );
  for (const command of commands) {
    io.log(`[local:preview] ALLOW BUILD_KIND=release vite ${command.args.join(' ')}`);
    const code = io.run(command);
    if (code !== 0) return code;
  }
  return 0;
}

if (isMain(import.meta.url)) {
  try {
    process.exitCode = runLocalPreview(process.cwd(), parsePreviewOptions(process.argv.slice(2)));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
