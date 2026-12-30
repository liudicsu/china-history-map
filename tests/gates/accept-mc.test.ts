import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildAcceptMcSteps,
  evaluateStep,
  parseAcceptMcArgs,
  parseAiLabelCoverage,
  parseReviewSummary,
  parseStyleLintSummary,
} from '../../scripts/validate/accept-mc';

const root = '/repo';

describe('accept:mc argument parsing', () => {
  it('defaults the size directory to <root>/dist', () => {
    expect(parseAcceptMcArgs([], root)).toEqual({ distDir: resolve(root, 'dist'), help: false });
  });

  it('accepts --dist-dir with a separate value or =', () => {
    expect(parseAcceptMcArgs(['--dist-dir', '/tmp/full'], root, '/work').distDir).toBe('/tmp/full');
    expect(parseAcceptMcArgs(['--dist-dir=full-dist'], root, '/work').distDir).toBe(
      resolve('/work', 'full-dist'),
    );
  });

  it('accepts --dir as an alias', () => {
    expect(parseAcceptMcArgs(['--dir', '/tmp/x'], root, '/work').distDir).toBe('/tmp/x');
  });

  it('rejects a missing value and unknown arguments', () => {
    expect(parseAcceptMcArgs(['--dist-dir'], root).error).toMatch(/需要一个目录路径参数/);
    expect(parseAcceptMcArgs(['--dist-dir='], root).error).toMatch(/需要一个目录路径参数/);
    expect(parseAcceptMcArgs(['--dist-dir', '--dir'], root).error).toMatch(/需要一个目录路径参数/);
    expect(parseAcceptMcArgs(['--wat'], root).error).toMatch(/未知参数/);
  });

  it('recognises --help', () => {
    expect(parseAcceptMcArgs(['--help'], root).help).toBe(true);
  });
});

describe('accept:mc gate list', () => {
  const steps = buildAcceptMcSteps('/tmp/full-dist');

  it('lists every automatable M-C gate in serial order', () => {
    expect(steps.map((step) => step.id)).toEqual([
      'tsc',
      'eslint',
      'prettier',
      'test',
      'data-validate',
      'style-lint',
      'ai-label',
      'review',
      'bundle',
      'size',
    ]);
  });

  it('keeps the strict command flags', () => {
    const byId = new Map(steps.map((step) => [step.id, step]));
    expect(byId.get('eslint')?.args).toEqual(['eslint', '.', '--max-warnings=0']);
    expect(byId.get('test')?.command).toBe('npx');
    expect(byId.get('test')?.args).toEqual([
      'vitest',
      'run',
      '--project',
      'unit',
      '--project',
      'gates',
    ]);
    expect(byId.get('data-validate')?.command).toBe('npm');
    expect(byId.get('data-validate')?.args).toEqual(['run', 'data:validate']);
    expect(byId.get('review')?.env).toEqual({ BUILD_KIND: 'release' });
    expect(byId.get('review')?.args).toContain('--min-coverage');
    expect(byId.get('review')?.args).toContain('--max-fail');
    expect(byId.get('bundle')?.args).toEqual([
      'tsx',
      'scripts/validate/bundle.ts',
      '/tmp/full-dist',
    ]);
    expect(byId.get('bundle')?.args).toEqual([
      'tsx',
      'scripts/validate/bundle.ts',
      '/tmp/full-dist',
    ]);
    expect(byId.get('size')?.args).toEqual([
      'tsx',
      'scripts/validate/size.ts',
      '--dir',
      '/tmp/full-dist',
    ]);
  });
});

describe('accept:mc summary parsing', () => {
  it('parses the style-lint summary', () => {
    expect(parseStyleLintSummary('style-lint: 0 error(s), 0 warning(s)\n')).toEqual({
      errors: 0,
      warnings: 0,
    });
    expect(parseStyleLintSummary('WARN x: y\nstyle-lint: 1 error(s), 179 warning(s)')).toEqual({
      errors: 1,
      warnings: 179,
    });
    expect(parseStyleLintSummary('nothing here')).toBeNull();
  });

  it('parses the review coverage summary with verdict counts', () => {
    expect(
      parseReviewSummary('review coverage: 562/562 (100.00%) [pass=535, doubt=27, fail=0]\n'),
    ).toEqual({
      reviewed: 562,
      entities: 562,
      coveragePercent: 100,
      pass: 535,
      doubt: 27,
      fail: 0,
    });
    expect(parseReviewSummary('review coverage: 562/562 (100.00%)')).toBeNull();
  });

  it('parses the ai-label coverage line', () => {
    expect(parseAiLabelCoverage('ai-label review coverage: 562/562 (100.00%)')).toEqual({
      reviewed: 562,
      entities: 562,
      coveragePercent: 100,
    });
    expect(parseAiLabelCoverage('ai-label: 0 error(s), 0 warning(s)')).toBeNull();
  });
});

describe('accept:mc pass/fail decisions', () => {
  const steps = new Map(buildAcceptMcSteps('/tmp/d').map((step) => [step.id, step]));
  const step = (id: string) => steps.get(id)!;

  it('fails any step with a non-zero exit code', () => {
    expect(evaluateStep(step('tsc'), 2, '').ok).toBe(false);
    expect(evaluateStep(step('tsc'), null, '').ok).toBe(false);
    expect(evaluateStep(step('tsc'), 0, '').ok).toBe(true);
  });

  it('fails style-lint on warnings even when its exit code is 0', () => {
    expect(evaluateStep(step('style-lint'), 0, 'style-lint: 0 error(s), 0 warning(s)').ok).toBe(
      true,
    );
    expect(evaluateStep(step('style-lint'), 0, 'style-lint: 0 error(s), 3 warning(s)').ok).toBe(
      false,
    );
    expect(evaluateStep(step('style-lint'), 0, 'style-lint: 1 error(s), 0 warning(s)').ok).toBe(
      false,
    );
    expect(evaluateStep(step('style-lint'), 0, 'no summary').ok).toBe(false);
  });

  it('fails ai-label when coverage is below 100% or errors exist', () => {
    const ok = 'ai-label review coverage: 562/562 (100.00%)\nai-label: 0 error(s), 0 warning(s)';
    expect(evaluateStep(step('ai-label'), 0, ok).ok).toBe(true);
    expect(
      evaluateStep(
        step('ai-label'),
        0,
        'ai-label review coverage: 560/562 (99.64%)\nai-label: 0 error(s), 0 warning(s)',
      ).ok,
    ).toBe(false);
    expect(
      evaluateStep(
        step('ai-label'),
        0,
        'ai-label review coverage: 0/0 (100.00%)\nai-label: 0 error(s), 0 warning(s)',
      ).ok,
    ).toBe(false);
    expect(
      evaluateStep(
        step('ai-label'),
        0,
        'ai-label review coverage: 562/562 (100.00%)\nai-label: 2 error(s), 0 warning(s)',
      ).ok,
    ).toBe(false);
  });

  it('reports review counts and fails on incomplete coverage or any fail verdict', () => {
    const ok = evaluateStep(
      step('review'),
      0,
      'review coverage: 562/562 (100.00%) [pass=535, doubt=27, fail=0]',
    );
    expect(ok.ok).toBe(true);
    expect(ok.detail).toContain('[pass=535, doubt=27, fail=0]');
    expect(
      evaluateStep(
        step('review'),
        0,
        'review coverage: 500/562 (88.97%) [pass=480, doubt=20, fail=0]',
      ).ok,
    ).toBe(false);
    expect(
      evaluateStep(
        step('review'),
        0,
        'review coverage: 562/562 (100.00%) [pass=534, doubt=27, fail=1]',
      ).ok,
    ).toBe(false);
    expect(evaluateStep(step('review'), 0, 'garbled').ok).toBe(false);
  });

  it('fails size when the directory was skipped or the summary is missing', () => {
    expect(
      evaluateStep(
        step('size'),
        0,
        'size: 150.41 MB (157712345 B, 600 files)\nsize: 0 error(s), 0 warning(s)',
      ).ok,
    ).toBe(true);
    expect(
      evaluateStep(step('size'), 0, 'size: dist/ 不存在，跳过\nsize: 0 error(s), 0 warning(s)').ok,
    ).toBe(false);
    expect(
      evaluateStep(
        step('size'),
        0,
        'size: 500.00 MB (1 B, 1 files)\nsize: 1 error(s), 0 warning(s)',
      ).ok,
    ).toBe(false);
  });
});
