import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  CLEAN_DATA_VALIDATORS,
  CLEAN_TEST_FILES,
  buildAcceptMcSteps,
  evaluateCleanValidator,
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

  it('recognises --full before or after the release directory', () => {
    expect(parseAcceptMcArgs(['--full', '--dist-dir', '/tmp/full'], root, '/work')).toEqual({
      distDir: '/tmp/full',
      help: false,
      full: true,
    });
    expect(parseAcceptMcArgs(['--dir=/tmp/full', '--full'], root, '/work').full).toBe(true);
    expect(parseAcceptMcArgs(['--full'], root)).toEqual({
      distDir: resolve(root, 'dist'),
      help: false,
      full: true,
    });
    expect(parseAcceptMcArgs(['--dist-dir', '--full'], root).error).toMatch(/需要一个目录路径参数/);
    expect(parseAcceptMcArgs(['--full=yes'], root).error).toMatch(/未知参数/);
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
      'test-clean',
      'data-validate-clean',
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
    expect(byId.get('test-clean')?.command).toBe('npx');
    expect(byId.get('test-clean')?.args).toEqual([
      'vitest',
      'run',
      '--project',
      'unit',
      '--project',
      'gates',
      '--maxWorkers=1',
      ...CLEAN_TEST_FILES,
    ]);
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

describe('accept:mc clean and full modes', () => {
  const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  const clean = buildAcceptMcSteps('/tmp/full-dist');
  const full = buildAcceptMcSteps('/tmp/full-dist', true);

  it('runs the 17 clean-tree validators serially by default', () => {
    const expected = [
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
    ];
    expect([...CLEAN_DATA_VALIDATORS]).toEqual(expected);
    expect(CLEAN_DATA_VALIDATORS).toHaveLength(17);
    expect(CLEAN_DATA_VALIDATORS as readonly string[]).toContain('lessons');
    expect(CLEAN_DATA_VALIDATORS as readonly string[]).toContain('licenses');
    expect(CLEAN_DATA_VALIDATORS as readonly string[]).toContain('locators');
    expect(CLEAN_DATA_VALIDATORS as readonly string[]).toContain('quotes');
    expect(CLEAN_DATA_VALIDATORS as readonly string[]).toContain('refs');
    const step = clean.find((item) => item.id === 'data-validate-clean');
    expect(step?.substeps?.map((sub) => sub.id)).toEqual(expected);
    for (const sub of step?.substeps ?? []) {
      expect(sub.command).toBe('npx');
      expect(sub.args).toEqual(['tsx', 'scripts/validate/' + sub.id + '.ts']);
      expect(existsSync(resolve(repo, sub.args[1]!)), sub.id).toBe(true);
    }
  });

  it('includes the required clean-tree tests and only existing unique files', () => {
    for (const file of [
      'tests/gates/review-release.test.ts',
      'tests/gates/accept-mc.test.ts',
      'tests/unit/static-pages.test.ts',
      'tests/gates/readme-licenses.test.ts',
      'tests/unit/attribution.test.ts',
      'tests/gates/attribution-consistency.test.ts',
      'tests/gates/lessons.test.ts',
      'tests/gates/locator-map.test.ts',
      'tests/gates/territory-tr53.test.ts',
      'tests/gates/quotes.test.ts',
      'tests/gates/size.test.ts',
      'tests/gates/style-sources.test.ts',
      'tests/gates/validate-fails.test.ts',
      'tests/unit/dialog-focus.test.ts',
      'tests/unit/app-url-index-sync.test.ts',
      'tests/unit/app-url-sync.test.ts',
      'tests/unit/swipe-overlay.test.ts',
      'tests/unit/wall-retry.test.ts',
      'tests/unit/entity-panel.test.ts',
      'tests/unit/ai-notice.test.ts',
      'tests/unit/econ.test.ts',
      'tests/unit/error-boundary.test.ts',
      'tests/unit/hukou-layer.test.ts',
      'tests/unit/review-doubt.test.ts',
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
    ]) {
      expect(CLEAN_TEST_FILES).toContain(file);
    }
    expect(new Set(CLEAN_TEST_FILES).size).toBe(CLEAN_TEST_FILES.length);
    for (const file of CLEAN_TEST_FILES) {
      expect(existsSync(resolve(repo, file)), file).toBe(true);
    }
    for (const file of ['tests/gates/territory.test.ts']) {
      expect(
        CLEAN_TEST_FILES.some((filter) => file.includes(filter)),
        file,
      ).toBe(false);
    }
  });

  it('runs all data validators and all unit/gates tests in full mode', () => {
    expect(full.map((step) => step.id)).toEqual([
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
    const byId = new Map(full.map((step) => [step.id, step]));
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
    expect(byId.get('data-validate')?.substeps).toBeUndefined();
    expect(full.slice(5)).toEqual(clean.slice(5));
    expect(full.slice(0, 3)).toEqual(clean.slice(0, 3));
  });

  it('fails clean validators on non-zero exits or reported errors', () => {
    expect(evaluateCleanValidator(0, 'licenses: 0 error(s), 0 warning(s)')).toBe(true);
    expect(evaluateCleanValidator(0, 'coverage: 0 error(s), 1 warning(s)')).toBe(true);
    expect(evaluateCleanValidator(1, 'licenses: 0 error(s), 0 warning(s)')).toBe(false);
    expect(evaluateCleanValidator(null, '')).toBe(false);
    expect(evaluateCleanValidator(0, 'licenses: 2 error(s), 0 warning(s)')).toBe(false);
    expect(evaluateCleanValidator(0, 'ERROR data: bad')).toBe(false);
  });

  it('summarises clean test runs and fails when they fail', () => {
    const step = clean.find((item) => item.id === 'test-clean')!;
    const output = [' Test Files  7 passed (7)', '      Tests  73 passed (73)'].join('\n');
    expect(evaluateStep(step, 0, output)).toMatchObject({
      ok: true,
      detail: '7 passed (7)；73 passed (73)',
    });
    expect(evaluateStep(step, 1, '').ok).toBe(false);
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
