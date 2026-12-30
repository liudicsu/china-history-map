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
  error?: string;
}

export interface AcceptMcStep {
  id: string;
  title: string;
  command: string;
  args: string[];
  env?: Record<string, string>;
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
  'usage: tsx scripts/validate/accept-mc.ts [--dist-dir <dir>]  (default dist; --dir is an alias)';

export function parseAcceptMcArgs(
  argv: string[],
  rootDir: string = ROOT_DIR,
  cwd: string = process.cwd(),
): AcceptMcArgs {
  let distDir = resolve(rootDir, 'dist');
  let help = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') {
      help = true;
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

  return { distDir, help };
}

export function buildAcceptMcSteps(distDir: string): AcceptMcStep[] {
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
    {
      id: 'test',
      title: 'Vitest 单测与门禁（unit + gates）',
      command: 'npx',
      args: ['vitest', 'run', '--project', 'unit', '--project', 'gates'],
    },
    {
      id: 'data-validate',
      title: '全量数据校验（npm run data:validate）',
      command: 'npm',
      args: ['run', 'data:validate'],
    },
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
    case 'test': {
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

function runStep(step: AcceptMcStep, rootDir: string): StepOutcome {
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

export function main(): void {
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

  const outcomes: StepOutcome[] = [];
  for (const step of buildAcceptMcSteps(args.distDir)) {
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
