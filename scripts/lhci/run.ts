/**
 * M6 6.7 — Lighthouse CI runner (desktop & mobile, home + static summary page).
 *
 * Ensures Lighthouse always audits a BUILD_KIND=release dist/ (preview builds
 * inject noindex meta tags that fail SEO), auto-detects Chrome/Chromium
 * (env CHROME_PATH -> system Chrome/Chromium -> Playwright Chromium), and runs
 * desktop/mobile configs serially so only one headless browser runs at a time.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { isMain } from '../lib/cli';

export type LhciMode = 'mobile' | 'desktop' | 'all';

export interface ReleaseDistCheck {
  ok: boolean;
  reason?: string;
}

const SYSTEM_CHROME_CANDIDATES = [
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];

export function validateReleaseDist(distDir: string): ReleaseDistCheck {
  const indexHtml = join(distDir, 'index.html');
  if (!existsSync(indexHtml)) {
    return {
      ok: false,
      reason: `Missing ${indexHtml}. Run "BUILD_KIND=release npm run build" first.`,
    };
  }
  const buildInfoPath = join(distDir, 'build-info.json');
  if (!existsSync(buildInfoPath)) {
    return {
      ok: false,
      reason: `Missing ${buildInfoPath}. Run "BUILD_KIND=release npm run build" first.`,
    };
  }
  try {
    const info = JSON.parse(readFileSync(buildInfoPath, 'utf8')) as { buildKind?: string };
    if (info.buildKind !== 'release') {
      return {
        ok: false,
        reason: `dist/build-info.json has buildKind="${String(info.buildKind ?? 'unknown')}". Lighthouse CI requires BUILD_KIND=release (preview builds add noindex).`,
      };
    }
  } catch (error) {
    return {
      ok: false,
      reason: `Failed to parse ${buildInfoPath}: ${String(error)}`,
    };
  }

  const staticPage = join(distDir, 'regime', 'northern-song', 'index.html');
  if (!existsSync(staticPage)) {
    return {
      ok: false,
      reason: `Missing static summary page ${staticPage}. Ensure static pages were generated.`,
    };
  }
  return { ok: true };
}

export async function resolveChromePath(
  env: NodeJS.ProcessEnv = process.env,
  exists: (p: string) => boolean = existsSync,
): Promise<string | null> {
  if (env.CHROME_PATH && exists(env.CHROME_PATH)) {
    return env.CHROME_PATH;
  }
  for (const candidate of SYSTEM_CHROME_CANDIDATES) {
    if (exists(candidate)) return candidate;
  }
  try {
    const pw = await import('@playwright/test');
    const pwPath = pw.chromium.executablePath();
    if (pwPath && exists(pwPath)) return pwPath;
  } catch {
    // Playwright not available or chromium not installed
  }
  return null;
}

function parseMode(argv: string[]): LhciMode {
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--mode' && argv[i + 1]) {
      const m = argv[i + 1];
      if (m === 'mobile' || m === 'desktop' || m === 'all') return m;
      throw new Error(`Invalid --mode "${m}". Expected mobile | desktop | all.`);
    }
  }
  return 'all';
}

function runSingleConfig(
  projectRoot: string,
  label: 'mobile' | 'desktop',
  configFile: string,
  chromePath: string,
): number {
  const outDir = join(projectRoot, '.lighthouseci', label);
  rmSync(outDir, { recursive: true, force: true });
  console.log(`\n=== Lighthouse CI (${label}) — ${configFile} ===`);
  const result = spawnSync('npx', ['lhci', 'autorun', `--config=${configFile}`], {
    cwd: projectRoot,
    stdio: 'inherit',
    env: { ...process.env, CHROME_PATH: chromePath },
  });
  return result.status ?? 1;
}

async function main(): Promise<void> {
  const mode = parseMode(process.argv.slice(2));
  const projectRoot = process.cwd();
  const distDir = resolve(projectRoot, 'dist');

  const check = validateReleaseDist(distDir);
  if (!check.ok) {
    console.error(`[lhci] ${check.reason}`);
    process.exit(1);
  }

  const chromePath = await resolveChromePath();
  if (!chromePath) {
    console.error(
      '[lhci] Could not locate Chrome/Chromium. Set CHROME_PATH or install Playwright Chromium.',
    );
    process.exit(1);
  }
  console.log(`[lhci] Using Chrome: ${chromePath}`);

  const runs: Array<{ label: 'desktop' | 'mobile'; config: string }> =
    mode === 'desktop'
      ? [{ label: 'desktop', config: 'lighthouserc.desktop.json' }]
      : mode === 'mobile'
        ? [{ label: 'mobile', config: 'lighthouserc.json' }]
        : [
            { label: 'desktop', config: 'lighthouserc.desktop.json' },
            { label: 'mobile', config: 'lighthouserc.json' },
          ];

  let exitCode = 0;
  for (const run of runs) {
    const code = runSingleConfig(projectRoot, run.label, run.config, chromePath);
    if (code !== 0) exitCode = code;
  }
  process.exit(exitCode);
}

if (isMain(import.meta.url)) {
  void main();
}
