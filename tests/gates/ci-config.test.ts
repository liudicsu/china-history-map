import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import semver from 'semver';
import { parse as parseYaml } from 'yaml';
import { describe, expect, it } from 'vitest';
import { CLEAN_CI_STEPS } from '../../scripts/validate/accept-mc';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../..');
const pagesUrl = 'https://liudicsu.github.io/china-history-map/';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readWorkflow(name: string): Record<string, unknown> {
  const text = readFileSync(join(repo, '.github', 'workflows', name), 'utf8');
  const parsed = parseYaml(text) as unknown;
  if (!isRecord(parsed)) throw new Error(`${name} is not a YAML mapping`);
  return parsed;
}

function workflowFiles(): string[] {
  return readdirSync(join(repo, '.github', 'workflows'))
    .filter((name) => /\.ya?ml$/.test(name))
    .sort();
}

function jobsOf(workflow: Record<string, unknown>): Record<string, Record<string, unknown>> {
  const jobs = workflow.jobs;
  if (!isRecord(jobs)) return {};
  return Object.fromEntries(
    Object.entries(jobs).filter((entry): entry is [string, Record<string, unknown>] =>
      isRecord(entry[1]),
    ),
  );
}

function grantsPagesWrite(permissions: unknown): boolean {
  if (permissions === 'write-all') return true;
  return isRecord(permissions) && permissions.pages === 'write';
}

function collectSteps(workflow: Record<string, unknown>): Record<string, unknown>[] {
  const jobs = workflow.jobs;
  if (!isRecord(jobs)) return [];
  return Object.values(jobs).flatMap((job) => {
    if (!isRecord(job) || !Array.isArray(job.steps)) return [];
    return job.steps.filter(isRecord);
  });
}

describe('ci-config gate', () => {
  it('@m0 deploys Pages only from v* and preview-* tags', () => {
    const pages = readWorkflow('pages.yml');
    const on = pages.on;
    expect(isRecord(on)).toBe(true);
    if (!isRecord(on)) return;

    expect(Object.keys(on).sort()).toEqual(['push']);
    expect(on.pull_request).toBeUndefined();

    const push = on.push;
    expect(isRecord(push)).toBe(true);
    if (!isRecord(push)) return;

    expect(Object.keys(push).sort()).toEqual(['tags']);
    expect(push.branches).toBeUndefined();
    expect(push.tags).toEqual(['v*', 'preview-*']);
  });

  it('@m0 grants Pages permissions only to the deploy job and verifies the deployed URL', () => {
    const pages = readWorkflow('pages.yml');

    // Top level: contents: read only.
    expect(pages.permissions).toEqual({ contents: 'read' });

    const jobs = jobsOf(pages);
    expect(Object.keys(jobs).sort()).toEqual(['build', 'deploy']);
    // Build job runs third-party code (setup-tools.sh, npm ci, data:fetch): contents: read only.
    expect(jobs.build.permissions).toEqual({ contents: 'read' });
    expect(jobs.deploy.permissions).toEqual({ pages: 'write', 'id-token': 'write' });

    const deploySteps = collectSteps({ jobs: { deploy: jobs.deploy } });
    expect(
      deploySteps.some(
        (step) => typeof step.uses === 'string' && step.uses.startsWith('actions/deploy-pages'),
      ),
    ).toBe(true);
    expect(
      collectSteps({ jobs: { build: jobs.build } }).some(
        (step) => typeof step.uses === 'string' && step.uses.startsWith('actions/deploy-pages'),
      ),
    ).toBe(false);

    const steps = collectSteps(pages);
    expect(
      steps.some((step) => {
        const run = step.run;
        return typeof run === 'string' && run.includes('curl -sfI') && run.includes(pagesUrl);
      }),
    ).toBe(true);
  });

  it('@m0 no workflow other than pages.yml deploys to Pages or gets pages: write', () => {
    const others = workflowFiles().filter((name) => name !== 'pages.yml');
    expect(others).toContain('ci.yml');
    for (const name of others) {
      const text = readFileSync(join(repo, '.github', 'workflows', name), 'utf8');
      const workflow = readWorkflow(name);
      expect(text, `${name} must not use actions/deploy-pages`).not.toMatch(
        /actions\/deploy-pages/,
      );
      expect(text, `${name} must not grant pages: write`).not.toMatch(/pages\s*:\s*write/);
      expect(grantsPagesWrite(workflow.permissions), name).toBe(false);
      for (const [jobName, job] of Object.entries(jobsOf(workflow))) {
        expect(grantsPagesWrite(job.permissions), `${name}#${jobName}`).toBe(false);
      }
    }
  });

  it('@m0 runs checks in CI and uploads dist as a preview artifact', () => {
    const ci = readWorkflow('ci.yml');
    const steps = collectSteps(ci);

    expect(
      steps.some((step) => typeof step.run === 'string' && step.run.includes('npm run check')),
    ).toBe(true);
    expect(
      steps.some(
        (step) =>
          typeof step.uses === 'string' &&
          step.uses.startsWith('actions/upload-artifact') &&
          isRecord(step.with) &&
          step.with.path === 'dist',
      ),
    ).toBe(true);
    expect(
      steps.some(
        (step) =>
          typeof step.uses === 'string' &&
          step.uses.startsWith('actions/upload-artifact') &&
          isRecord(step.with) &&
          typeof step.with.path === 'string' &&
          step.with.path.replace(/\/$/, '') === 'reports',
      ),
    ).toBe(true);
  });

  it('@m0 validates setup-tools.sh on ubuntu-24.04 in CI before npm ci', () => {
    const ci = readWorkflow('ci.yml');
    for (const job of Object.values(jobsOf(ci))) expect(job['runs-on']).toBe('ubuntu-24.04');
    // TR-206: checked per job. Every job that installs system tools must install and verify
    // them before its own `npm ci`; the offline clean-gate job installs no system tools and
    // must not fetch or build external data.
    let toolJobs = 0;
    for (const [jobName, job] of Object.entries(jobsOf(ci))) {
      const steps = Array.isArray(job.steps) ? job.steps.filter(isRecord) : [];
      const runs = steps.map((step) => (typeof step.run === 'string' ? step.run.trim() : ''));
      const install = runs.findIndex((run) => run === 'bash scripts/setup-tools.sh');
      const npmCi = runs.findIndex((run) => run === 'npm ci');
      expect(npmCi, `${jobName}: npm ci`).toBeGreaterThanOrEqual(0);
      if (install < 0) {
        expect(
          runs.some(
            (run) => run.includes('npm run data:fetch') || run.includes('npm run data:build'),
          ),
          `${jobName}: jobs without setup-tools must not fetch/build data`,
        ).toBe(false);
        continue;
      }
      toolJobs += 1;
      const check = runs.findIndex((run) => run === 'bash scripts/setup-tools.sh --check');
      expect(check, `${jobName}: setup-tools --check`).toBeGreaterThan(install);
      expect(npmCi, `${jobName}: npm ci after setup-tools --check`).toBeGreaterThan(check);
    }
    expect(toolJobs).toBeGreaterThanOrEqual(3);
  });

  it('@m0 keeps generated reports out of git', () => {
    const gitignore = readFileSync(join(repo, '.gitignore'), 'utf8').split(/\r?\n/);
    expect(gitignore).toContain('reports/*');
    expect(gitignore).toContain('!reports/.gitkeep');
    const tracked = execFileSync('git', ['ls-files', 'reports'], { cwd: repo, encoding: 'utf8' })
      .split('\n')
      .filter(Boolean);
    expect(tracked).toEqual(['reports/.gitkeep']);
  });

  it('@m0 pins the gate scripts and Node version', () => {
    const packageJson = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8')) as Record<
      string,
      unknown
    >;
    const scripts = packageJson.scripts;
    expect(isRecord(scripts)).toBe(true);
    if (!isRecord(scripts)) return;

    expect(String(scripts.test)).toContain('--project gates');

    const accept = String(scripts['accept:m0']);
    expect(accept).toContain('--passWithNoTests');
    expect(accept).toContain('--pass-with-no-tests');

    // Node policy comes from package.json engines (single source of truth); .nvmrc must name a
    // version that satisfies it. A bare major (e.g. `24`) means "latest of that major".
    const engines = packageJson.engines;
    expect(isRecord(engines)).toBe(true);
    if (!isRecord(engines)) return;
    const range = String(engines.node);
    expect(semver.validRange(range), `engines.node = ${range}`).not.toBeNull();

    const nvmrc = readFileSync(join(repo, '.nvmrc'), 'utf8').trim().replace(/^v/, '');
    const match = nvmrc.match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?$/);
    expect(match, `.nvmrc = ${nvmrc}`).not.toBeNull();
    if (!match) return;
    if (match[3] !== undefined) {
      expect(semver.satisfies(nvmrc, range), `.nvmrc ${nvmrc} vs ${range}`).toBe(true);
    } else {
      // Bare major or major.minor: setup-node resolves the newest matching release, so the
      // range must admit some version in that line (e.g. `24` → ^24.0.0).
      const line = match[2] === undefined ? `${match[1]}.x` : `${match[1]}.${match[2]}.x`;
      expect(semver.intersects(line, range), `.nvmrc ${nvmrc} vs ${range}`).toBe(true);
    }
    // The runtime running this test must itself satisfy engines.
    expect(semver.satisfies(process.versions.node, range)).toBe(true);

    // @types/node is pinned exactly and its major equals the .nvmrc major (round-2 A1).
    const devDeps = packageJson.devDependencies;
    expect(isRecord(devDeps)).toBe(true);
    if (!isRecord(devDeps)) return;
    const typesNode = String(devDeps['@types/node']);
    expect(typesNode, '@types/node must be an exact version').toMatch(/^\d+\.\d+\.\d+$/);
    expect(semver.major(typesNode)).toBe(Number(match[1]));
  });

  it('@m0 both workflows verify Node against package.json engines via semver', () => {
    for (const name of ['ci.yml', 'pages.yml']) {
      const runs = collectSteps(readWorkflow(name)).map((step) => String(step.run ?? ''));
      expect(
        runs.some(
          (run) =>
            run.includes('npx --yes semver -r') &&
            run.includes("require('./package.json').engines.node") &&
            run.includes('node -v'),
        ),
        name,
      ).toBe(true);
      // No other hard-coded Node version checks.
      expect(
        runs.some((run) => /22\.1[23]/.test(run)),
        name,
      ).toBe(false);
    }
  });

  it('@m0 CI fetches pinned Wikisource texts (exact cache key) before npm run check', () => {
    const steps = collectSteps(readWorkflow('ci.yml'));
    const cacheIdx = steps.findIndex(
      (step) =>
        String(step.uses ?? '').startsWith('actions/cache') &&
        isRecord(step.with) &&
        step.with.path === 'data-raw/wikisource',
    );
    expect(cacheIdx).toBeGreaterThanOrEqual(0);
    const cache = steps[cacheIdx].with as Record<string, unknown>;
    // TR-134: Wikisource-only keys also hash the committed frozen seed tree.
    expect(cache.key).toBe(
      "wikisource-${{ hashFiles('data-src/wikisource-books.yaml', 'scripts/fetch/**', 'data-src/wikisource-frozen/**') }}",
    );
    expect(cache['restore-keys']).toBeUndefined();
    const runs = steps.map((step) => String(step.run ?? '').trim());
    const fetchIdx = runs.indexOf('npm run data:fetch -- --only=wikisource');
    const checkIdx = runs.indexOf('npm run check');
    expect(fetchIdx).toBeGreaterThan(cacheIdx);
    expect(checkIdx).toBeGreaterThan(fetchIdx);
  });

  it('@m0 data-raw caches: misc/wikisource hash books+frozen; CHGIS hashes ARCHIVE only', () => {
    // TR-132/134 split: redistributable data-raw (misc + Wikisource-only) hash books/frozen
    // seeds; CHGIS is separate (EULA) and must not require wikisource-books.yaml.
    const booksPattern = /hashFiles\([^)]*'data-src\/wikisource-books\.yaml'/;
    const frozenWsPattern = /data-src\/wikisource-frozen\/\*\*/;
    const fetchFrozenPattern = /data-src\/fetch-frozen\/\*\*/;
    const chgisArchive =
      "data-raw-chgis-${{ hashFiles('data-src/regimes/territory/upstream/chgis-v6/ARCHIVE.json') }}";
    const cacheSteps: { workflow: string; name: string; with: Record<string, unknown> }[] = [];
    for (const workflow of workflowFiles()) {
      for (const step of collectSteps(readWorkflow(workflow))) {
        if (!String(step.uses ?? '').startsWith('actions/cache')) continue;
        if (!isRecord(step.with)) continue;
        if (typeof step.with.path !== 'string' || !step.with.path.startsWith('data-raw')) continue;
        cacheSteps.push({
          workflow,
          name: String(step.name ?? step.uses ?? ''),
          with: step.with,
        });
      }
    }
    expect(
      cacheSteps.length,
      'data-raw cache steps across ci.yml+pages.yml',
    ).toBeGreaterThanOrEqual(3);

    let sawMisc = 0;
    let sawChgis = 0;
    let sawWikisourceOnly = 0;
    for (const { workflow, name, with: cacheWith } of cacheSteps) {
      const label = `${workflow}#${name}`;
      const key = String(cacheWith.key ?? '');
      expect(cacheWith['restore-keys'], label).toBeUndefined();

      if (key.startsWith('data-raw-chgis-')) {
        sawChgis += 1;
        expect(key, label).toBe(chgisArchive);
        expect(key, label).not.toMatch(booksPattern);
        expect(String(cacheWith.path), label).toBe('data-raw/chgis-v6');
        continue;
      }

      if (key.startsWith('data-raw-misc-')) {
        sawMisc += 1;
        expect(key, label).toMatch(booksPattern);
        expect(key, label).toMatch(frozenWsPattern);
        expect(key, label).toMatch(fetchFrozenPattern);
        expect(String(cacheWith.path), label).toContain('data-raw/wikisource');
        expect(String(cacheWith.path), label).toContain('data-raw/ddbc');
        expect(String(cacheWith.path), label).toContain('data-raw/naturalearth');
        expect(String(cacheWith.path), label).toContain('data-raw/geoboundaries');
        expect(String(cacheWith.path), label).toContain('data-raw/MANIFEST.json');
        continue;
      }

      if (key.startsWith('wikisource-')) {
        sawWikisourceOnly += 1;
        expect(key, label).toMatch(booksPattern);
        expect(key, label).toMatch(frozenWsPattern);
        expect(String(cacheWith.path), label).toBe('data-raw/wikisource');
        continue;
      }

      throw new Error(`${label}: unexpected data-raw cache key ${key}`);
    }
    expect(sawMisc, 'non-CHGIS misc caches').toBeGreaterThanOrEqual(2); // ci + pages
    expect(sawChgis, 'CHGIS caches').toBeGreaterThanOrEqual(2); // ci + pages
    expect(sawWikisourceOnly, 'Wikisource-only caches').toBeGreaterThanOrEqual(2); // ci + browsers-extra
  });

  it('@m4 DEM package cache: exact key, no restore-keys, before data:build (ci+pages)', () => {
    for (const workflow of ['ci.yml', 'pages.yml'] as const) {
      const doc = readWorkflow(workflow);
      const steps = collectSteps(doc);
      const dem = steps.find((step) => String(step.name ?? '') === 'Cache DEM package');
      expect(dem, `${workflow} Cache DEM package`).toBeDefined();
      const with_ = (dem?.with ?? {}) as Record<string, unknown>;
      expect(String(with_.key)).toBe(
        "dem-pmtiles-${{ hashFiles('scripts/build/dem.ts', 'data-src/dem/**', 'public/data/dem/SOURCES.json') }}",
      );
      expect(with_['restore-keys'], workflow).toBeUndefined();
      const path = String(with_.path ?? '');
      expect(path).toContain('public/data/dem/dem-cn-z7.pmtiles');
      expect(path).toContain('public/data/dem/dem-mvp-z10.pmtiles');
      const demIdx = steps.findIndex((step) => String(step.name ?? '') === 'Cache DEM package');
      const buildIdx = steps.findIndex(
        (step) => String(step.run ?? '').trim() === 'npm run data:build',
      );
      expect(demIdx).toBeGreaterThanOrEqual(0);
      expect(buildIdx).toBeGreaterThan(demIdx);
    }
  });

  it('@m0 no workflow sets QUOTES_ALLOW_MISSING', () => {
    for (const name of workflowFiles()) {
      const text = readFileSync(join(repo, '.github', 'workflows', name), 'utf8');
      expect(text, name).not.toMatch(/QUOTES_ALLOW_MISSING/);
    }
  });

  it('@m0 pages.yml: exact data-raw cache key, main-ancestor check, check+e2e before deploy, release reports', () => {
    const pages = readWorkflow('pages.yml');
    const build = jobsOf(pages).build;
    const steps = collectSteps({ jobs: { build } });
    const runs = steps.map((step) => String(step.run ?? '').trim());

    // TR-133/134: pages.yml splits redistributable data-raw from CHGIS (no restore-keys).
    const misc = steps.find((step) => String(step.name ?? '') === 'Cache data-raw (non-CHGIS)');
    const chgis = steps.find((step) => String(step.name ?? '') === 'Cache CHGIS');
    expect(misc).toBeDefined();
    expect(chgis).toBeDefined();
    const miscWith = (misc?.with ?? {}) as Record<string, unknown>;
    const chgisWith = (chgis?.with ?? {}) as Record<string, unknown>;
    expect(String(miscWith.key)).toBe(
      "data-raw-misc-${{ hashFiles('scripts/fetch/**', 'data-src/wikisource-books.yaml', 'data-src/fetch-frozen/**', 'data-src/wikisource-frozen/**') }}",
    );
    expect(String(chgisWith.key)).toBe(
      "data-raw-chgis-${{ hashFiles('data-src/regimes/territory/upstream/chgis-v6/ARCHIVE.json') }}",
    );
    expect(String(miscWith.path)).toContain('data-raw/wikisource');
    expect(String(chgisWith.path)).toBe('data-raw/chgis-v6');
    expect(miscWith['restore-keys']).toBeUndefined();
    expect(chgisWith['restore-keys']).toBeUndefined();

    const ancestor = runs.findIndex(
      (run) =>
        run.includes('git fetch origin main') &&
        run.includes('git merge-base --is-ancestor "$GITHUB_SHA" origin/main'),
    );
    expect(ancestor).toBeGreaterThanOrEqual(0);

    const check = runs.indexOf('npm run check');
    const pw = runs.indexOf('npx playwright install --with-deps chromium webkit');
    const e2e = runs.indexOf('npm run e2e');
    const upload = steps.findIndex((step) =>
      String(step.uses ?? '').startsWith('actions/upload-pages-artifact'),
    );
    expect(check).toBeGreaterThan(ancestor);
    expect(pw).toBeGreaterThan(check);
    expect(e2e).toBeGreaterThan(pw);
    expect(upload).toBeGreaterThan(e2e);
    // e2e (and the build) run with the tag's BUILD_KIND.
    expect(String((build.env as Record<string, unknown> | undefined)?.BUILD_KIND)).toContain(
      "startsWith(github.ref, 'refs/tags/v') && 'release' || 'preview'",
    );

    const reports = steps.find(
      (step) =>
        String(step.uses ?? '').startsWith('actions/upload-artifact') &&
        isRecord(step.with) &&
        String(step.with.path).replace(/\/$/, '') === 'reports',
    );
    expect(reports).toBeDefined();
    expect(String(reports?.if)).toContain("startsWith(github.ref, 'refs/tags/v')");
    expect((reports?.with as Record<string, unknown>)['retention-days']).toBe(90);
  });

  it('@m0 both workflows use the same major version of each shared action', () => {
    const shared = [
      'actions/checkout',
      'actions/setup-node',
      'actions/cache',
      'actions/upload-artifact',
      'actions/upload-pages-artifact',
      'actions/deploy-pages',
    ];
    const majors = new Map<string, Set<string>>();
    for (const name of workflowFiles()) {
      for (const step of collectSteps(readWorkflow(name))) {
        const uses = String(step.uses ?? '');
        const [action, ref] = uses.split('@');
        if (!shared.includes(action)) continue;
        const major = (ref ?? '').match(/^v?(\d+)/)?.[1] ?? ref;
        if (!majors.has(action)) majors.set(action, new Set());
        majors.get(action)?.add(major);
      }
    }
    for (const action of shared) {
      expect(
        majors.get(action)?.size ?? 0,
        `${action} used with one major version`,
      ).toBeLessThanOrEqual(1);
    }
    expect(majors.get('actions/deploy-pages')?.size).toBe(1);
  });

  it('@m0 tools/ is ignored except its README', () => {
    execFileSync('git', ['check-ignore', '-q', 'tools/mysql2sqlite'], { cwd: repo });
    const tracked = execFileSync('git', ['ls-files', 'tools'], { cwd: repo, encoding: 'utf8' })
      .split('\n')
      .filter(Boolean);
    expect(tracked).toEqual(['tools/README.md']);
  });

  it('@m1 CI has ci / browsers-extra / qa jobs with the merged pipeline', () => {
    const ci = readWorkflow('ci.yml');
    const jobs = jobsOf(ci);
    expect(Object.keys(jobs).sort()).toEqual(['browsers-extra', 'ci', 'clean-gate', 'qa']);

    const ciSteps = collectSteps({ jobs: { ci: jobs.ci } });
    const runs = ciSteps.map((step) => String(step.run ?? '').trim());

    const setup = runs.findIndex((run) => run === 'bash scripts/setup-tools.sh');
    const fetch = runs.indexOf('npm run data:fetch');
    const build = runs.indexOf('npm run data:build');
    const check = runs.indexOf('npm run check');
    const accept = runs.indexOf('npm run accept:m1:vitest');
    expect(setup).toBeGreaterThanOrEqual(0);
    expect(fetch).toBeGreaterThan(setup);
    expect(build).toBeGreaterThan(fetch);
    expect(check).toBeGreaterThan(build);
    expect(accept).toBeGreaterThanOrEqual(0);

    expect(ciSteps.some((step) => isRecord(step.env) && step.env.REQUIRE_DDBC_SQLITE === '1')).toBe(
      true,
    );
    expect(ciSteps.some((step) => String(step.run ?? '').includes('npx playwright install'))).toBe(
      true,
    );
    expect(
      ciSteps.some((step) =>
        String(step.run ?? '').includes('npx playwright install --with-deps chromium'),
      ),
    ).toBe(true);

    for (const artifact of ['public-data', 'reports', 'preview-dist']) {
      expect(
        ciSteps.some(
          (step) =>
            String(step.uses ?? '').startsWith('actions/upload-artifact@') &&
            isRecord(step.with) &&
            step.with.name === artifact,
        ),
        `uploads ${artifact}`,
      ).toBe(true);
    }
  });

  it('@m1 clean-gate is a blocking offline gate with every clean-tree check, and the full-data ci job stays intact but non-blocking', () => {
    const ci = readWorkflow('ci.yml');
    const jobs = jobsOf(ci);
    const gate = jobs['clean-gate'];
    expect(gate).toBeDefined();
    if (!gate) return;

    // Runs on every pull_request / push (workflow triggers), and blocks.
    expect(gate.if).toBeUndefined();
    expect(gate['continue-on-error']).toBeUndefined();
    expect(gate.needs).toBeUndefined();
    const on = ci.on;
    expect(isRecord(on) && isRecord(on.pull_request) && isRecord(on.push)).toBe(true);

    const steps = Array.isArray(gate.steps) ? gate.steps.filter(isRecord) : [];
    for (const step of steps) {
      expect(step['continue-on-error'], String(step.name)).toBeUndefined();
      expect(step.if, String(step.name)).toBeUndefined();
    }
    const runs = steps.map((step) => String(step.run ?? ''));
    const text = runs.join('\n');

    // No external data download and no private data.
    expect(text).not.toContain('data:fetch');
    expect(text).not.toContain('dataverse');
    expect(JSON.stringify(gate)).not.toContain('data-private');
    expect(JSON.stringify(gate)).not.toContain('secrets.');

    const indexOfRun = (predicate: (run: string) => boolean) => runs.findIndex(predicate);
    const npmCi = indexOfRun((run) => run.trim() === 'npm ci');
    const required: [string, (run: string) => boolean][] = [
      ['tsc', (run) => run.trim() === 'npx tsc --noEmit'],
      ['eslint', (run) => run.trim() === 'npx eslint . --max-warnings=0'],
      ['prettier', (run) => run.trim() === 'npx prettier --check .'],
      ...CLEAN_CI_STEPS.map((id): [string, (run: string) => boolean] => [
        id,
        (run) => run.trim() === 'npx tsx scripts/validate/accept-mc.ts --step ' + id,
      ]),
      ['release build', (run) => run.trim() === 'npx vite build'],
    ];
    expect(npmCi).toBeGreaterThanOrEqual(0);
    let previous = npmCi;
    for (const [label, predicate] of required) {
      const index = indexOfRun(predicate);
      expect(index, `clean-gate runs ${label}`).toBeGreaterThan(previous);
      previous = index;
    }
    const review = steps.find(
      (step) =>
        String(step.run ?? '').trim() === 'npx tsx scripts/validate/accept-mc.ts --step review',
    );
    expect(isRecord(review?.env) ? review?.env.BUILD_KIND : undefined).toBe('release');
    const build = steps.find((step) => String(step.run ?? '').trim() === 'npx vite build');
    expect(isRecord(build?.env) ? build?.env.BUILD_KIND : undefined).toBe('release');

    expect([...CLEAN_CI_STEPS]).toEqual([
      'test-clean',
      'data-validate-clean',
      'style-lint',
      'ai-label',
      'review',
    ]);
    // Only clean-gate may omit system tools.
    for (const [jobName, job] of Object.entries(jobs)) {
      if (jobName === 'clean-gate') continue;
      const jobSteps = Array.isArray(job.steps) ? job.steps.filter(isRecord) : [];
      expect(
        jobSteps.some((step) => String(step.run ?? '').trim() === 'bash scripts/setup-tools.sh'),
        jobName + ': installs system tools',
      ).toBe(true);
    }

    // Full-data job: non-blocking, but every original step is still present and blocking within it.
    const full = jobs.ci;
    expect(full['continue-on-error']).toBe(true);
    const fullSteps = Array.isArray(full.steps) ? full.steps.filter(isRecord) : [];
    const fullRuns = fullSteps.map((step) => String(step.run ?? '').trim());
    for (const command of [
      'npm run data:fetch',
      'npm run data:build',
      'npm run accept:m1:vitest',
      'npm run check',
      'npm run build',
    ]) {
      expect(fullRuns, `ci keeps ${command}`).toContain(command);
    }
    for (const step of fullSteps) {
      if (String(step.run ?? '').includes('playwright install') && step.id === 'pw-install')
        continue;
      expect(step['continue-on-error'], `ci step ${String(step.name)}`).toBeUndefined();
    }
  });

  it('@m1 ci job requires the DDBC sqlite for accept:m1:vitest (REQUIRE_DDBC_SQLITE=1) and no other job sets it', () => {
    const ci = readWorkflow('ci.yml');
    const jobs = jobsOf(ci);

    const ciSteps = Array.isArray(jobs.ci?.steps) ? jobs.ci.steps.filter(isRecord) : [];
    const accept = ciSteps.find((step) => step.run === 'npm run accept:m1:vitest');
    expect(accept).toBeDefined();
    expect(isRecord(accept?.env) ? accept?.env.REQUIRE_DDBC_SQLITE : undefined).toBe('1');

    const otherJobSetsRequirement = (workflow: Record<string, unknown>, skippedJob: string) => {
      if (isRecord(workflow.env) && workflow.env.REQUIRE_DDBC_SQLITE !== undefined) return true;
      for (const [jobName, job] of Object.entries(jobsOf(workflow))) {
        if (jobName === skippedJob) continue;
        if (isRecord(job.env) && job.env.REQUIRE_DDBC_SQLITE !== undefined) return true;
        const steps = Array.isArray(job.steps) ? job.steps.filter(isRecord) : [];
        if (
          steps.some((step) => isRecord(step.env) && step.env.REQUIRE_DDBC_SQLITE !== undefined)
        ) {
          return true;
        }
      }
      return false;
    };

    expect(otherJobSetsRequirement(ci, 'ci')).toBe(false);
    expect(otherJobSetsRequirement(readWorkflow('pages.yml'), '')).toBe(false);
  });

  it('@m1 ci job runs @m<N> Vitest + Playwright e2e on cached chromium browsers', () => {
    const ci = readWorkflow('ci.yml');
    const jobs = jobsOf(ci);
    const merged = jobs.ci;
    expect(merged).toBeDefined();

    const steps = collectSteps({ jobs: { ci: merged } });
    const runIdx = steps.findIndex((step) => {
      const run = String(step.run ?? '');
      return (
        run.includes('-t "@m${{ steps.milestone.outputs.n }}"') &&
        run.includes('--grep @m${{ steps.milestone.outputs.n }}') &&
        run.includes('--project=chromium') &&
        !String(step.uses ?? '').startsWith('actions/')
      );
    });
    expect(runIdx).toBeGreaterThanOrEqual(0);

    const installIdx = steps.findIndex((step) => {
      const run = String(step.run ?? '');
      return (
        run.includes('npx playwright install') &&
        run.includes('chromium') &&
        !run.includes('webkit')
      );
    });
    expect(installIdx).toBeGreaterThanOrEqual(0);
    expect(installIdx).toBeLessThan(runIdx);

    const cacheIdx = steps.findIndex(
      (step, index) =>
        index < installIdx &&
        String(step.uses ?? '').startsWith('actions/cache@') &&
        isRecord(step.with) &&
        step.with.path === '~/.cache/ms-playwright' &&
        step.with['restore-keys'] === undefined,
    );
    expect(cacheIdx).toBeGreaterThanOrEqual(0);
  });

  it('@m1 npm run local keeps BUILD_KIND=release gates and does not relax them', () => {
    const packageJson = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8')) as Record<
      string,
      unknown
    >;
    const scripts = packageJson.scripts;
    expect(isRecord(scripts)).toBe(true);
    if (!isRecord(scripts)) return;
    const local = String(scripts.local ?? '');
    expect(local).toContain('BUILD_KIND=release');
    expect(local).toContain('data:build');
    expect(local).toContain('data:validate');
    expect(local).toMatch(/vite preview|preview --port 4173/);
    // Must not strip release by forcing preview
    expect(local).not.toMatch(/BUILD_KIND=preview/);
  });

  it('@m1 accept:m1 splits into a browser-free Vitest part and a Playwright part', () => {
    const packageJson = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8')) as Record<
      string,
      unknown
    >;
    const scripts = packageJson.scripts;
    expect(isRecord(scripts)).toBe(true);
    if (!isRecord(scripts)) return;

    const vitest = String(scripts['accept:m1:vitest']);
    expect(vitest).toContain('vitest run');
    expect(vitest).toContain('-t "@m1"');
    expect(vitest).toContain('--passWithNoTests');
    expect(vitest).not.toContain('playwright');

    const e2e = String(scripts['accept:m1:e2e']);
    expect(e2e).toContain('playwright test --grep @m1');
    expect(e2e).toContain('--pass-with-no-tests');

    expect(scripts['accept:m1']).toBe('npm run accept:m1:vitest && npm run accept:m1:e2e');
  });

  it('@m0 check runs prettier --check and formatting commits are blame-ignored', () => {
    const packageJson = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8')) as Record<
      string,
      unknown
    >;
    const scripts = packageJson.scripts;
    expect(isRecord(scripts)).toBe(true);
    if (!isRecord(scripts)) return;

    expect(scripts['format:check']).toBe('prettier --check .');
    expect(String(scripts.check)).toContain('npm run format:check');

    const blame = readFileSync(join(repo, '.git-blame-ignore-revs'), 'utf8').split(/\r?\n/);
    const revisions = blame.filter((line) => line.trim() !== '' && !line.trim().startsWith('#'));
    expect(revisions.length).toBeGreaterThan(0);
    for (const revision of revisions) expect(revision).toMatch(/^[0-9a-f]{40}$/);
    expect(revisions).toContain('3eb782093f146e60f7c17ce90e5475a596da25fb');
  });

  it('@m1 only the qa job mounts data-private/', () => {
    for (const name of workflowFiles()) {
      for (const [jobName, job] of Object.entries(jobsOf(readWorkflow(name)))) {
        const text = JSON.stringify(job);
        const mentions = text.includes('data-private') || text.includes('DATA_PRIVATE');
        expect(mentions, `${name}#${jobName}`).toBe(name === 'ci.yml' && jobName === 'qa');
      }
    }
  });

  it('@m1 qa runs only on main/workflow_dispatch, is environment-gated, and is the only secret reader', () => {
    const ci = readWorkflow('ci.yml');
    const on = ci.on;
    expect(isRecord(on)).toBe(true);
    if (!isRecord(on)) return;
    expect(on.workflow_dispatch).toBeDefined();

    const qa = jobsOf(ci).qa;
    expect(qa).toBeDefined();
    if (!qa) return;

    const condition = String(qa.if ?? '');
    expect(condition).toContain("github.event_name == 'push'");
    expect(condition).toContain('refs/heads/main');
    expect(condition).toContain('workflow_dispatch');
    expect(condition).not.toContain('pull_request');

    const environment = qa.environment;
    const environmentName =
      typeof environment === 'string'
        ? environment
        : isRecord(environment)
          ? environment.name
          : undefined;
    expect(environmentName).toBe('data-private');

    expect(isRecord(qa.env) ? qa.env.DATA_PRIVATE_URL : undefined).toBeUndefined();
    expect(isRecord(ci.env) ? ci.env.DATA_PRIVATE_URL : undefined).toBeUndefined();

    const secretSteps = collectSteps(ci).filter((step) =>
      JSON.stringify(step).includes('secrets.DATA_PRIVATE_URL'),
    );
    expect(secretSteps).toHaveLength(1);
    const mount = secretSteps[0];
    expect(mount.id).toBe('mount');
    expect(isRecord(mount.env) ? mount.env.DATA_PRIVATE_URL : undefined).toBe(
      '${{ secrets.DATA_PRIVATE_URL }}',
    );

    const text = readFileSync(join(repo, '.github', 'workflows', 'ci.yml'), 'utf8');
    expect(text.match(/secrets\.DATA_PRIVATE_URL/g) ?? []).toHaveLength(1);
  });

  it('@m1 every setup-tools job configures apt retries and caches apt archives before installing', () => {
    const ci = readWorkflow('ci.yml');
    for (const [name, job] of Object.entries(jobsOf(ci))) {
      const steps = Array.isArray(job.steps) ? job.steps.filter(isRecord) : [];
      const setupIdx = steps.findIndex(
        (step) => String(step.run ?? '').trim() === 'bash scripts/setup-tools.sh',
      );
      if (setupIdx === -1) continue;

      const retriesIdx = steps.findIndex((step) => {
        const run = String(step.run ?? '');
        return (
          run.includes('Acquire::Retries "3"') &&
          run.includes('Timeout') &&
          run.includes('/etc/apt/apt.conf.d/')
        );
      });
      expect(retriesIdx, `${name}: apt retries before setup-tools`).toBeGreaterThanOrEqual(0);
      expect(retriesIdx, `${name}: apt retries before setup-tools`).toBeLessThan(setupIdx);

      const cacheIdx = steps.findIndex(
        (step) =>
          String(step.uses ?? '').startsWith('actions/cache@') &&
          isRecord(step.with) &&
          step.with.path === '~/.cache/apt-archives' &&
          step.with['restore-keys'] === undefined,
      );
      expect(cacheIdx, `${name}: apt cache before setup-tools`).toBeGreaterThanOrEqual(0);
      expect(cacheIdx, `${name}: apt cache before setup-tools`).toBeLessThan(setupIdx);
    }

    expect(isRecord(ci.env) ? ci.env.APT_ARCHIVES_DIR : undefined).toBe(
      '/home/runner/.cache/apt-archives',
    );

    const text = readFileSync(join(repo, 'scripts/setup-tools.sh'), 'utf8');
    for (const needle of [
      'Acquire::Retries=3',
      'Acquire::http::Timeout=',
      'APT_ARCHIVES_DIR',
      '--no-download',
    ]) {
      expect(text, needle).toContain(needle);
    }
  });

  it('@m1 caches Playwright browsers only where they are installed', () => {
    const ci = readWorkflow('ci.yml');
    const jobs = jobsOf(ci);

    expect(jobs.data).toBeUndefined();

    for (const name of ['ci', 'browsers-extra']) {
      const job = jobs[name];
      expect(job, name).toBeDefined();
      const steps = Array.isArray(job?.steps) ? job.steps.filter(isRecord) : [];
      const installs = steps.filter((step) =>
        String(step.run ?? '').includes('playwright install'),
      );
      expect(installs.length, `${name}: installs browsers`).toBeGreaterThan(0);

      steps.forEach((step, index) => {
        if (!String(step.run ?? '').includes('playwright install')) return;
        const cacheIdx = steps.findIndex(
          (candidate, candidateIndex) =>
            candidateIndex < index &&
            String(candidate.uses ?? '').startsWith('actions/cache@') &&
            isRecord(candidate.with) &&
            candidate.with.path === '~/.cache/ms-playwright' &&
            candidate.with['restore-keys'] === undefined,
        );
        expect(cacheIdx, `${name}: Playwright cache before install`).toBeGreaterThanOrEqual(0);
      });
    }

    const ciSteps = Array.isArray(jobs.ci?.steps) ? jobs.ci.steps.filter(isRecord) : [];
    const defaultInstalls = ciSteps.filter((step) =>
      String(step.run ?? '').includes('playwright install'),
    );
    expect(defaultInstalls.length).toBeGreaterThan(0);
    expect(
      defaultInstalls.every(
        (step) =>
          String(step.run ?? '').includes('chromium') && !String(step.run ?? '').includes('webkit'),
      ),
      'ci default path installs chromium only',
    ).toBe(true);
  });

  it('@m0 install scripts are approved only for pinned better-sqlite3 and esbuild', () => {
    const pkg = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8')) as Record<
      string,
      unknown
    >;
    const allow = pkg.allowScripts;
    expect(isRecord(allow)).toBe(true);
    if (!isRecord(allow)) return;
    const approved = Object.entries(allow)
      .filter(([, v]) => v === true)
      .map(([k]) => k);
    for (const entry of approved)
      expect(entry, entry).toMatch(/^(better-sqlite3|esbuild)@\d+\.\d+\.\d+$/);
    expect(approved.some((e) => e.startsWith('better-sqlite3@'))).toBe(true);
    expect(approved.some((e) => e.startsWith('esbuild@'))).toBe(true);

    // Every installed copy of an approved package must be covered by a pinned entry, so a new
    // version (e.g. mapshaper's second better-sqlite3) needs explicit re-approval.
    const lock = JSON.parse(readFileSync(join(repo, 'package-lock.json'), 'utf8')) as {
      packages: Record<string, { version?: string; hasInstallScript?: boolean }>;
    };
    const installed = Object.entries(lock.packages)
      .filter(([path, meta]) => path !== '' && meta.hasInstallScript)
      .map(([path, meta]) => `${path.split('node_modules/').pop()}@${meta.version}`);
    for (const id of installed) {
      const name = id.slice(0, id.lastIndexOf('@'));
      if (name === 'better-sqlite3' || name === 'esbuild') expect(approved, id).toContain(id);
      else expect(allow[name] === true || approved.includes(id), id).toBe(false);
    }
  });

  it('@m1 every job in every workflow sets timeout-minutes', () => {
    for (const name of workflowFiles()) {
      for (const [jobName, job] of Object.entries(jobsOf(readWorkflow(name)))) {
        const timeout = job['timeout-minutes'];
        expect(typeof timeout, `${name}#${jobName}`).toBe('number');
        expect(Number(timeout), `${name}#${jobName}`).toBeGreaterThan(0);
        // jobs.ci raised to 300 (run 41383363938 Accept milestone headroom); keep ceiling aligned with ci.yml
        expect(Number(timeout), `${name}#${jobName}`).toBeLessThanOrEqual(300);
      }
    }
  });

  it('@m1 Playwright browser install: first attempt 12 minutes, one automatic 8-minute retry', () => {
    const found = new Set<string>();
    for (const name of workflowFiles()) {
      for (const [jobName, job] of Object.entries(jobsOf(readWorkflow(name)))) {
        const steps = Array.isArray(job.steps) ? job.steps.filter(isRecord) : [];
        const installs = steps.filter((step) =>
          String(step.run ?? '').includes('playwright install'),
        );
        if (installs.length === 0) continue;
        found.add(`${name}#${jobName}`);
        expect(installs, `${name}#${jobName}`).toHaveLength(2);
        const [attempt, retry] = installs;
        expect(typeof attempt.id, `${name}#${jobName}`).toBe('string');
        expect(String(attempt.id), `${name}#${jobName}`).not.toBe('');
        expect(attempt['continue-on-error'], `${name}#${jobName}`).toBe(true);
        expect(attempt['timeout-minutes'], `${name}#${jobName}`).toBe(12);
        expect(steps.indexOf(retry), `${name}#${jobName}`).toBeGreaterThan(steps.indexOf(attempt));
        expect(retry['timeout-minutes'], `${name}#${jobName}`).toBe(8);
        expect(retry['continue-on-error'], `${name}#${jobName}`).toBeUndefined();
        expect(String(retry.if), `${name}#${jobName}`).toContain(`steps.${attempt.id}.outcome`);
        // The retry re-runs the same command after killing the timed-out attempt's apt-get,
        // which otherwise keeps holding /var/lib/apt/lists/lock.
        const retryRun = String(retry.run).trim().split('\n');
        expect(retryRun.at(-1)?.trim(), `${name}#${jobName}`).toBe(String(attempt.run).trim());
        expect(String(retry.run), `${name}#${jobName}`).toContain('pkill -KILL -x apt-get');
      }
    }
    for (const key of ['ci.yml#ci', 'ci.yml#browsers-extra']) {
      expect(found.has(key), key).toBe(true);
    }
  });

  it('@m1 ci job has 300 minutes, browsers-extra and qa set timeout-minutes', () => {
    const jobs = jobsOf(readWorkflow('ci.yml'));
    expect(jobs.ci['timeout-minutes']).toBe(300);
    expect(typeof jobs['browsers-extra']['timeout-minutes']).toBe('number');
    expect(typeof jobs.qa['timeout-minutes']).toBe('number');
  });

  it('@m1 ci job uploads the derived basemap layers with public-data', () => {
    const jobs = jobsOf(readWorkflow('ci.yml'));
    const steps = Array.isArray(jobs.ci?.steps) ? jobs.ci.steps.filter(isRecord) : [];
    const upload = steps.find(
      (step) =>
        String(step.uses ?? '').startsWith('actions/upload-artifact') &&
        isRecord(step.with) &&
        step.with.name === 'public-data',
    );
    expect(upload).toBeDefined();
    const uploadWith = (upload?.with ?? {}) as Record<string, unknown>;
    expect(isRecord(uploadWith)).toBe(true);
    expect(String(uploadWith.path)).toContain('public/data');
    expect(String(uploadWith.path)).toContain('data-raw/MANIFEST.json');
    expect(String(uploadWith.path)).toContain('data-build/basemap');
  });
});

describe('declaration archive is excluded from every lint/format/scan', () => {
  const archive = 'data-src/basemap/declarations';
  const archived = readdirSync(join(repo, archive)).map((name) => join(repo, archive, name));

  it('@m0 the archive holds the pinned HTML snapshots and UN PDFs', () => {
    expect(archived.some((file) => file.endsWith('.html'))).toBe(true);
    expect(archived.some((file) => file.endsWith('.un.pdf'))).toBe(true);
  });

  it('@m0 prettier ignores the archive', async () => {
    const prettier = await import('prettier');
    for (const file of archived) {
      const info = await prettier.getFileInfo(file, {
        ignorePath: [join(repo, '.prettierignore')],
      });
      expect(info.ignored, file).toBe(true);
    }
  });

  it('@m0 eslint ignores the archive', async () => {
    const { ESLint } = await import('eslint');
    const eslint = new ESLint({ cwd: repo });
    for (const file of archived) {
      expect(await eslint.isPathIgnored(file), file).toBe(true);
    }
    // A lintable extension inside the archive must be ignored by an explicit entry,
    // not merely because no config matches .html/.pdf/.txt.
    expect(await eslint.isPathIgnored(join(repo, archive, 'probe.js'))).toBe(true);
    expect(await eslint.isPathIgnored(join(repo, 'data-src/basemap/probe.js'))).toBe(false);
  });

  it('@m0 style-lint and content scanners never list archive files', async () => {
    const { styleLintFilePaths } = await import('../../scripts/validate/style-lint');
    const { contentFilePaths, isDeclarationArchivePath } = await import('../../scripts/lib/io');
    const scanned = [...styleLintFilePaths(repo), ...contentFilePaths(repo)];
    expect(scanned.length).toBeGreaterThan(0);
    expect(scanned.filter((file) => isDeclarationArchivePath(file, repo))).toEqual([]);
    expect(scanned.filter((file) => file.includes(`${archive}/`))).toEqual([]);
    for (const file of archived) expect(isDeclarationArchivePath(file, repo), file).toBe(true);
  });

  it('@m0 git stores the archive byte-for-byte (no EOL normalization)', () => {
    const attributes = readFileSync(join(repo, '.gitattributes'), 'utf8');
    expect(attributes).toMatch(/^data-src\/basemap\/declarations\/\*\* -text$/m);
  });
});
