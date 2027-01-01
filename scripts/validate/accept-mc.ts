/**
 * M-C automated acceptance gate (TASKS M-C: 🤖 npm run check, style-lint 0 命中,
 * ai-label 100%, review coverage 100% / 0 fail, C.4 size ≤ 450 MB, §15.4 bundle).
 *
 * Runs every automatable M-C gate serially and prints one summary. Human gates
 * (C.1/C.2 owner sign-off, C.3 owner spot check, C.5 real-device walkthrough)
 * are NOT automated here and are never reported as passed by this script.
 *
 * Usage:
 *   npm run accept:mc
 *   npm run accept:mc -- --dist-dir <full release dir>
 *   npm run accept:mc -- --full --dist-dir <full release dir>
 *
 * Default mode runs validators and tests that do not require data-raw/ or
 * data-build/. --full runs every data validator and every unit/gates test.
 *
 * --dist-dir (alias --dir) selects the release directory measured by size.ts
 * and by the bundle budget (default: dist). Point it at a release directory
 * that also contains the published data/ files.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';

export interface AcceptMcArgs {
  distDir: string;
  help: boolean;
  full?: boolean;
  error?: string;
}

export interface AcceptMcStep {
  id: string;
  title: string;
  command: string;
  args: string[];
  env?: Record<string, string>;
  /** When present, these commands run serially as one aggregate step. */
  substeps?: AcceptMcStep[];
}

export interface IssueSummary {
  errors: number;
  warnings: number;
}

export interface ReviewSummary {
  reviewed: number;
  entities: number;
  coveragePercent: number;
  pass: number;
  doubt: number;
  fail: number;
}

export interface CoverageSummary {
  reviewed: number;
  entities: number;
  coveragePercent: number;
}

export interface StepOutcome {
  step: AcceptMcStep;
  ok: boolean;
  exitCode: number | null;
  detail: string;
}

export const USAGE =
  'usage: tsx scripts/validate/accept-mc.ts [--full] [--dist-dir <dir>]  (default dist; --dir is an alias; --full runs all data validators and unit/gates tests)';

/** Data validators verified to pass without data-raw/ or data-build/. */
export const CLEAN_DATA_VALIDATORS = [
  'attribution-consistency',
  'baselines',
  'capital-site-repaint',
  'cn-authority',
  'coverage',
  'duplicate-keys',
  'eras',
  'lessons',
  'licenses',
  'lineage',
  'locators',
  'numbers',
  'quotes',
  'readme-licenses',
  'refs',
  'regimes',
  'schema',
] as const;

/**
 * Unit/gates test files verified to pass quickly on a clean tree.
 * Tests needing fetched/built data and slow territory tests remain part of
 * --full.
 */
export const CLEAN_TEST_FILES: readonly string[] = [
  'src/learn/grade.test.ts',
  'src/learn/load.test.ts',
  'src/learn/order.test.ts',
  'src/learn/progress.idb.test.ts',
  'src/learn/progress.test.ts',
  'src/lib/era/core.test.ts',
  'src/store/map-commands.test.ts',
  'tests/gates/accept-mc.test.ts',
  'tests/gates/ai-label.test.ts',
  'tests/gates/attribution-consistency.test.ts',
  'tests/gates/baselines.test.ts',
  'tests/gates/basemap-attribution.test.ts',
  'tests/gates/basemap-docs.test.ts',
  'tests/gates/basemap-fetch.test.ts',
  'tests/gates/basemap-validate.test.ts',
  'tests/gates/capital-site-repaint-audit.test.ts',
  'tests/gates/ci-config.test.ts',
  'tests/gates/cn-authority.test.ts',
  'tests/gates/duplicate-keys.test.ts',
  'tests/gates/eras-claims.test.ts',
  'tests/gates/eras-continuity-allow.test.ts',
  'tests/gates/eras-license.test.ts',
  'tests/gates/eras-not-imported.test.ts',
  'tests/gates/eras-overrides.test.ts',
  'tests/gates/http-retry.test.ts',
  'tests/gates/islands-authority.test.ts',
  'tests/gates/lessons.test.ts',
  'tests/gates/licenses.test.ts',
  'tests/gates/locator-map.test.ts',
  'tests/gates/numbers.test.ts',
  'tests/gates/preview.test.ts',
  'tests/gates/quotes.test.ts',
  'tests/gates/readme-licenses.test.ts',
  'tests/gates/refs.test.ts',
  'tests/gates/regimes-build-imports.test.ts',
  'tests/gates/regimes.test.ts',
  'tests/gates/retired-regime-ids.test.ts',
  'tests/gates/review-coverage.test.ts',
  'tests/gates/review-release.test.ts',
  'tests/gates/review.test.ts',
  'tests/gates/schema.test.ts',
  'tests/gates/size.test.ts',
  'tests/gates/style-lint.test.ts',
  'tests/gates/style-sources.test.ts',
  'tests/gates/territory-tr40-hebei.test.ts',
  'tests/gates/territory-tr40.test.ts',
  'tests/gates/territory-tr41-jingdong-dong.test.ts',
  'tests/gates/territory-tr41-jingdong.test.ts',
  'tests/gates/territory-tr41-jingxi-nan.test.ts',
  'tests/gates/territory-tr41-jingxi.test.ts',
  'tests/gates/territory-tr41-seam-land.test.ts',
  'tests/gates/territory-tr41.test.ts',
  'tests/gates/territory-tr42-huainan.test.ts',
  'tests/gates/territory-tr43-liangzhe.test.ts',
  'tests/gates/territory-tr44-jiangnan.test.ts',
  'tests/gates/territory-tr45-jinghu.test.ts',
  'tests/gates/territory-tr46-fujian.test.ts',
  'tests/gates/territory-tr47-guangnan.test.ts',
  'tests/gates/territory-tr48-pingzhou.test.ts',
  'tests/gates/territory-tr49-concave.test.ts',
  'tests/gates/territory-tr49.test.ts',
  'tests/gates/territory-tr53.test.ts',
  'tests/gates/territory-tr54.test.ts',
  'tests/gates/validate-fails.test.ts',
  'tests/gates/wikisource.test.ts',
  'tests/gates/yaml-errors.test.ts',
  'tests/unit/a11y-tables-budget.test.ts',
  'tests/unit/admin-units.test.ts',
  'tests/unit/ai-notice.test.ts',
  'tests/unit/app-url-index-sync.test.ts',
  'tests/unit/app-url-sync.test.ts',
  'tests/unit/attribution.test.ts',
  'tests/unit/basemap-build.test.ts',
  'tests/unit/basemap-gap-report.test.ts',
  'tests/unit/basemap-lib.test.ts',
  'tests/unit/basemap-valid.test.ts',
  'tests/unit/blocks-dissolve.test.ts',
  'tests/unit/campaigns.test.ts',
  'tests/unit/caoyun-layer.test.ts',
  'tests/unit/capital-display.test.ts',
  'tests/unit/capital-period-names.test.ts',
  'tests/unit/capital-split.test.ts',
  'tests/unit/cbdb.test.ts',
  'tests/unit/chart-dock.test.ts',
  'tests/unit/chgis-v6.test.ts',
  'tests/unit/cnnum.test.ts',
  'tests/unit/config.test.ts',
  'tests/unit/coverage-rate.test.ts',
  'tests/unit/dialog-focus.test.ts',
  'tests/unit/econ.test.ts',
  'tests/unit/elevation-profile.test.ts',
  'tests/unit/entity-panel.test.ts',
  'tests/unit/eras-build.test.ts',
  'tests/unit/eras-continuity.test.ts',
  'tests/unit/eras-follow.test.ts',
  'tests/unit/eras-merge-era.test.ts',
  'tests/unit/eras-regime-ids.test.ts',
  'tests/unit/error-boundary.test.ts',
  'tests/unit/gen-era-expect-xtj.test.ts',
  'tests/unit/hukou-layer.test.ts',
  'tests/unit/lhci-config.test.ts',
  'tests/unit/lineage-validate.test.ts',
  'tests/unit/local-preview.test.ts',
  'tests/unit/lookup-pmtiles-faces.test.ts',
  'tests/unit/lookup-worker.test.ts',
  'tests/unit/map-attribution.test.ts',
  'tests/unit/map-territory.test.ts',
  'tests/unit/map-url.test.ts',
  'tests/unit/mobile-layout.test.ts',
  'tests/unit/modood-places.test.ts',
  'tests/unit/offline-sw.test.ts',
  'tests/unit/passes.test.ts',
  'tests/unit/price.test.ts',
  'tests/unit/regimes-build.test.ts',
  'tests/unit/regimes-lib.test.ts',
  'tests/unit/review-doubt.test.ts',
  'tests/unit/route-graph.test.ts',
  'tests/unit/route-speed.test.ts',
  'tests/unit/schema.test.ts',
  'tests/unit/search-29.test.ts',
  'tests/unit/shortcuts.test.ts',
  'tests/unit/static-pages.test.ts',
  'tests/unit/style-lint-tr191.test.ts',
  'tests/unit/terrain.test.ts',
  'tests/unit/territory-borrow-style.test.ts',
  'tests/unit/territory-borrow.test.ts',
  'tests/unit/territory-clip-chgis-by-tan.test.ts',
  'tests/unit/territory-gap-disclosure.test.ts',
  'tests/unit/territory-layer-stream-write.test.ts',
  'tests/unit/territory-reclip-chgis-union-cache.test.ts',
  'tests/unit/territory-reclip-chgis.test.ts',
  'tests/unit/tgaz.test.ts',
  'tests/unit/timeline-years.test.ts',
  'tests/unit/units-pipeline.test.ts',
  'tests/unit/viewport.test.ts',
  'tests/unit/swipe-overlay.test.ts',
  'tests/unit/wall-retry.test.ts',
  'tests/unit/walls.test.ts',
  'tests/unit/wikisource-nav-chrome.test.ts',
  'tests/unit/year-clamp-notice.test.ts',
  'tests/unit/async-resilience.test.ts',
  'tests/unit/tr214-p2.test.ts',
  'tests/unit/tr218-p2.test.ts',
  'tests/unit/tr219-reader-jargon.test.ts',
  'tests/unit/tr220-lazy-loading.test.ts',
  'tests/unit/tr222-p1.test.ts',
  'tests/unit/tr223-p2.test.ts',
  'tests/unit/tr225-search-pinyin-boundary.test.ts',
  'tests/unit/tr227-r6-p1.test.ts',
  'tests/unit/tr228-r6-p2.test.ts',
  'tests/unit/tr230-overlay-and-tree-timing.test.ts',
  'tests/unit/tr232-onboarding-compare.test.ts',
  'tests/unit/tr233-r7-p1.test.ts',
  'tests/unit/tr234-r7-p2.test.ts',
  'tests/unit/tr235-focus-and-guided-dock.test.ts',
  'tests/unit/tr236-r8-p1.test.ts',
  'tests/unit/tr237-r8-p2.test.ts',
  'tests/unit/tr238-r9-p2.test.ts',
  'tests/unit/z-index-layers.test.ts',
  'tests/unit/zh.test.ts',
];

export function parseAcceptMcArgs(
  argv: string[],
  rootDir: string = ROOT_DIR,
  cwd: string = process.cwd(),
): AcceptMcArgs {
  let distDir = resolve(rootDir, 'dist');
  let help = false;
  let full = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') {
      help = true;
      continue;
    }
    if (arg === '--full') {
      full = true;
      continue;
    }
    const [name, inline] = arg.includes('=') ? arg.split(/=(.*)/s, 2) : [arg, undefined];
    if (name !== '--dist-dir' && name !== '--dir') {
      return { distDir, help, error: `未知参数：${arg}` };
    }
    const raw = inline ?? argv[index + 1];
    if (inline === undefined) index += 1;
    if (raw === undefined || raw.trim() === '' || raw.startsWith('--')) {
      return { distDir, help, error: `${name} 需要一个目录路径参数` };
    }
    distDir = resolve(cwd, raw);
  }

  return full ? { distDir, help, full: true } : { distDir, help };
}

export function buildAcceptMcSteps(distDir: string, full = false): AcceptMcStep[] {
  const dataAndTests: AcceptMcStep[] = full
    ? [
        {
          id: 'test',
          title: 'Vitest 全量单测与门禁（unit + gates）',
          command: 'npx',
          args: ['vitest', 'run', '--project', 'unit', '--project', 'gates'],
        },
        {
          id: 'data-validate',
          title: '全量数据校验（npm run data:validate）',
          command: 'npm',
          args: ['run', 'data:validate'],
        },
      ]
    : [
        {
          id: 'test-clean',
          title: `Vitest 干净树单测与门禁（${CLEAN_TEST_FILES.length} 个测试文件）`,
          command: 'npx',
          args: [
            'vitest',
            'run',
            '--project',
            'unit',
            '--project',
            'gates',
            '--maxWorkers=1',
            ...CLEAN_TEST_FILES,
          ],
        },
        {
          id: 'data-validate-clean',
          title: `干净树数据校验（${CLEAN_DATA_VALIDATORS.length} 个校验器）`,
          command: 'npx',
          args: ['tsx', ...CLEAN_DATA_VALIDATORS.map((name) => `scripts/validate/${name}.ts`)],
          substeps: CLEAN_DATA_VALIDATORS.map((name) => ({
            id: name,
            title: name,
            command: 'npx',
            args: ['tsx', `scripts/validate/${name}.ts`],
          })),
        },
      ];
  return [
    { id: 'tsc', title: 'TypeScript 类型检查', command: 'npx', args: ['tsc', '--noEmit'] },
    {
      id: 'eslint',
      title: 'ESLint（--max-warnings=0）',
      command: 'npx',
      args: ['eslint', '.', '--max-warnings=0'],
    },
    {
      id: 'prettier',
      title: 'Prettier 格式检查',
      command: 'npx',
      args: ['prettier', '--check', '.'],
    },
    ...dataAndTests,
    {
      id: 'style-lint',
      title: 'style-lint（0 error / 0 warning）',
      command: 'npx',
      args: ['tsx', 'scripts/validate/style-lint.ts'],
    },
    {
      id: 'ai-label',
      title: 'ai-label（AI 标识 100%）',
      command: 'npx',
      args: ['tsx', 'scripts/validate/ai-label.ts'],
    },
    {
      id: 'review',
      title: 'review（BUILD_KIND=release，覆盖 100%、0 fail）',
      command: 'npx',
      args: ['tsx', 'scripts/validate/review.ts', '--min-coverage', '1', '--max-fail', '0'],
      env: { BUILD_KIND: 'release' },
    },
    {
      id: 'bundle',
      title: 'validate:bundle（首屏 JS ≤ 400 KB gzip、首屏数据 ≤ 1 MB gzip）',
      command: 'npx',
      args: ['tsx', 'scripts/validate/bundle.ts', distDir],
    },
    {
      id: 'size',
      title: 'size（全站 ≤ 450 MB、单文件 ≤ 100 MB）',
      command: 'npx',
      args: ['tsx', 'scripts/validate/size.ts', '--dir', distDir],
    },
  ];
}

export function parseIssueSummary(output: string, label: string): IssueSummary | null {
  const pattern = new RegExp(
    `^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}: (\\d+) error\\(s\\), (\\d+) warning\\(s\\)\\s*$`,
    'm',
  );
  const match = pattern.exec(output);
  if (!match) return null;
  return { errors: Number(match[1]), warnings: Number(match[2]) };
}

export function parseStyleLintSummary(output: string): IssueSummary | null {
  return parseIssueSummary(output, 'style-lint');
}

export function parseReviewSummary(output: string): ReviewSummary | null {
  const match =
    /^review coverage: (\d+)\/(\d+) \(([\d.]+)%\) \[pass=(\d+), doubt=(\d+), fail=(\d+)\]\s*$/m.exec(
      output,
    );
  if (!match) return null;
  return {
    reviewed: Number(match[1]),
    entities: Number(match[2]),
    coveragePercent: Number(match[3]),
    pass: Number(match[4]),
    doubt: Number(match[5]),
    fail: Number(match[6]),
  };
}

export function parseAiLabelCoverage(output: string): CoverageSummary | null {
  const match = /^ai-label review coverage: (\d+)\/(\d+) \(([\d.]+)%\)\s*$/m.exec(output);
  if (!match) return null;
  return {
    reviewed: Number(match[1]),
    entities: Number(match[2]),
    coveragePercent: Number(match[3]),
  };
}

function coverageFull(summary: CoverageSummary): boolean {
  return summary.entities > 0 && summary.reviewed === summary.entities;
}

/**
 * Decide whether a finished step passed. Exit status must be 0, and gates whose
 * own exit code ignores warnings or coverage are re-checked from their output:
 * - style-lint: warnings do not change its exit code, so 0 warning is enforced here;
 * - ai-label: coverage is printed but not enforced by its exit code;
 * - review: coverage/fail are enforced by flags, parsing guards against format drift;
 * - size: a missing default dist is "skipped" with exit 0, so the summary line is required.
 */
export function evaluateStep(
  step: AcceptMcStep,
  exitCode: number | null,
  output: string,
): StepOutcome {
  const fail = (detail: string): StepOutcome => ({ step, ok: false, exitCode, detail });
  const pass = (detail: string): StepOutcome => ({ step, ok: true, exitCode, detail });

  if (exitCode !== 0) return fail(`退出码 ${exitCode ?? 'null'}`);

  switch (step.id) {
    case 'test':
    case 'test-clean': {
      const files = /Test Files\s+([^\n]+)/.exec(output);
      const tests = /Tests\s+([^\n]+)/.exec(output);
      const detail = files && tests ? `${files[1]!.trim()}；${tests[1]!.trim()}` : '通过';
      return pass(detail);
    }
    case 'data-validate': {
      const okCount = (output.match(/^[a-z0-9-]+: ok\s*$/gm) ?? []).length;
      return pass(okCount > 0 ? `${okCount} 项数据校验通过` : '通过');
    }
    case 'style-lint': {
      const summary = parseStyleLintSummary(output);
      if (!summary) return fail('无法解析 style-lint 汇总行');
      const detail = `${summary.errors} error / ${summary.warnings} warning`;
      return summary.errors === 0 && summary.warnings === 0 ? pass(detail) : fail(detail);
    }
    case 'ai-label': {
      const issues = parseIssueSummary(output, 'ai-label');
      const coverage = parseAiLabelCoverage(output);
      if (!issues || !coverage) return fail('无法解析 ai-label 汇总行');
      const detail = `覆盖 ${coverage.reviewed}/${coverage.entities}，${issues.errors} error / ${issues.warnings} warning`;
      return issues.errors === 0 && coverageFull(coverage) ? pass(detail) : fail(detail);
    }
    case 'review': {
      const summary = parseReviewSummary(output);
      if (!summary) return fail('无法解析 review 汇总行');
      const detail = `覆盖 ${summary.reviewed}/${summary.entities}（${summary.coveragePercent}%）[pass=${summary.pass}, doubt=${summary.doubt}, fail=${summary.fail}]`;
      return coverageFull(summary) && summary.fail === 0 ? pass(detail) : fail(detail);
    }
    case 'size': {
      const issues = parseIssueSummary(output, 'size');
      const total = /^size: ([\d.]+) MB \((\d+) B, (\d+) files\)\s*$/m.exec(output);
      if (!issues || !total) return fail('无法解析 size 汇总行（目录缺失或被跳过）');
      const detail = `${total[1]} MB（${total[2]} B，${total[3]} files），${issues.errors} error / ${issues.warnings} warning`;
      return issues.errors === 0 ? pass(detail) : fail(detail);
    }
    case 'bundle': {
      const js = /首屏 JS 合计：raw [\d.]+ KB \| gzip ([\d.]+) KB/.exec(output);
      const data = /首屏数据合计：raw [\d.]+ KB \| gzip ([\d.]+) KB/.exec(output);
      const detail = js && data ? `首屏 JS gzip ${js[1]} KB，首屏数据 gzip ${data[1]} KB` : '通过';
      return pass(detail);
    }
    default:
      return pass('通过');
  }
}

/** A clean-tree validator must exit successfully and report no errors. */
export function evaluateCleanValidator(exitCode: number | null, output: string): boolean {
  if (exitCode !== 0) return false;
  return !/\b[1-9]\d* error\(s\)/.test(output) && !/^ERROR\b/m.test(output);
}

function runAggregateStep(step: AcceptMcStep, rootDir: string): StepOutcome {
  const substeps = step.substeps ?? [];
  const emit = (text: string): void => {
    process.stdout.write(text + '\n');
  };
  emit('');
  emit('===== [' + step.id + '] ' + step.title + ' =====');
  const failed: string[] = [];
  for (const sub of substeps) {
    const result = spawnSync(sub.command, sub.args, {
      cwd: rootDir,
      env: { ...process.env, ...(sub.env ?? {}) },
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
    const output = (result.stdout ?? '') + '\n' + (result.stderr ?? '');
    emit('$ ' + sub.command + ' ' + sub.args.join(' '));
    emit(output.trimEnd());
    if (result.error) emit('无法启动：' + result.error.message);
    const ok = evaluateCleanValidator(result.status, output) && !result.error;
    emit(sub.id + ': ' + (ok ? 'ok' : 'FAILED'));
    if (!ok) failed.push(sub.id);
  }
  return failed.length === 0
    ? {
        step,
        ok: true,
        exitCode: 0,
        detail: substeps.length + '/' + substeps.length + ' 项数据校验通过',
      }
    : {
        step,
        ok: false,
        exitCode: 1,
        detail: failed.length + ' 项数据校验失败：' + failed.join(', '),
      };
}

function runStep(step: AcceptMcStep, rootDir: string): StepOutcome {
  if (step.substeps) return runAggregateStep(step, rootDir);
  const result = spawnSync(step.command, step.args, {
    cwd: rootDir,
    env: { ...process.env, ...(step.env ?? {}) },
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  process.stdout.write(`\n===== [${step.id}] ${step.title} =====\n`);
  process.stdout.write(`$ ${step.command} ${step.args.join(' ')}\n`);
  process.stdout.write(output.endsWith('\n') ? output : `${output}\n`);
  if (result.error) {
    return { step, ok: false, exitCode: null, detail: `无法启动：${result.error.message}` };
  }
  return evaluateStep(step, result.status, output);
}

/** Pre-build clean-tree steps that CI clean-gate runs one by one before the release build. */
export const CLEAN_CI_STEPS = [
  'test-clean',
  'data-validate-clean',
  'style-lint',
  'ai-label',
  'review',
] as const;

/**
 * CI: `tsx scripts/validate/accept-mc.ts --step <id>` runs one pre-build clean-tree step
 * with exactly the same command and pass/fail evaluation as the full accept:mc run.
 */
function runSingleCleanStep(argv: string[]): void {
  const id = argv[1];
  if (
    argv.length !== 2 ||
    id === undefined ||
    !(CLEAN_CI_STEPS as readonly string[]).includes(id)
  ) {
    console.error(
      'accept:mc: 用法：tsx scripts/validate/accept-mc.ts --step <' +
        CLEAN_CI_STEPS.join('|') +
        '>',
    );
    process.exitCode = 1;
    return;
  }
  const step = buildAcceptMcSteps(resolve(ROOT_DIR, 'dist')).find((item) => item.id === id);
  if (!step) {
    console.error('accept:mc: 未找到步骤 ' + String(id));
    process.exitCode = 1;
    return;
  }
  const outcome = runStep(step, ROOT_DIR);
  console.log((outcome.ok ? 'PASS' : 'FAIL') + '  ' + step.id + '  ' + outcome.detail);
  if (!outcome.ok) process.exitCode = 1;
}

export function main(): void {
  if (process.argv[2] === '--step') {
    runSingleCleanStep(process.argv.slice(2));
    return;
  }
  const args = parseAcceptMcArgs(process.argv.slice(2));
  if (args.help) {
    console.log(USAGE);
    return;
  }
  if (args.error) {
    console.error(`accept:mc: ${args.error}`);
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }
  if (!existsSync(args.distDir) || !statSync(args.distDir).isDirectory()) {
    console.error(
      `accept:mc: 发布目录不存在或不是目录：${args.distDir}（先运行 BUILD_KIND=release npm run build）`,
    );
    process.exitCode = 1;
    return;
  }

  console.log('accept:mc — M-C 自动化门禁（人工签核/抽检/真机项不在此判定）');
  console.log(`发布目录（size 与 bundle）：${args.distDir}`);
  console.log(
    args.full
      ? '模式：full（全量数据校验与全量 unit/gates 测试）'
      : '模式：默认（干净树）；依赖 data-raw/data-build 的完整校验请使用 --full',
  );

  const outcomes: StepOutcome[] = [];
  for (const step of buildAcceptMcSteps(args.distDir, Boolean(args.full))) {
    outcomes.push(runStep(step, ROOT_DIR));
  }

  console.log('\n===== accept:mc 汇总 =====');
  for (const outcome of outcomes) {
    console.log(`${outcome.ok ? 'PASS' : 'FAIL'}  ${outcome.step.id.padEnd(10)} ${outcome.detail}`);
  }
  const review = outcomes.find((outcome) => outcome.step.id === 'review');
  if (review) {
    console.log(
      'note: review 中的 doubt 条目不由本脚本判定为通过；C.3 要求无 doubt/fail 上线，须由所有者决断（见 docs/review/mc-readiness-checklist.md）。',
    );
  }
  console.log(
    'note: C.1/C.2 所有者签核、C.3 所有者抽检、C.5 真机实测不在自动化范围内，状态以 docs/review/mc-readiness-checklist.md 为准。',
  );

  const failed = outcomes.filter((outcome) => !outcome.ok);
  if (failed.length > 0) {
    console.log(`accept:mc: FAILED（${failed.map((outcome) => outcome.step.id).join(', ')}）`);
    process.exitCode = 1;
  } else {
    console.log(`accept:mc: 自动化门禁全部通过（${outcomes.length}/${outcomes.length}）`);
  }
}

if (isMain(import.meta.url)) main();
