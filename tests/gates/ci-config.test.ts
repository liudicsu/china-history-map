import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import semver from 'semver';
import { parse as parseYaml } from 'yaml';
import { describe, expect, it } from 'vitest';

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
      expect(text, `${name} must not use actions/deploy-pages`).not.toMatch(/actions\/deploy-pages/);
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
    const runs = collectSteps(ci).map((step) => (typeof step.run === 'string' ? step.run.trim() : ''));
    const install = runs.findIndex((run) => run === 'bash scripts/setup-tools.sh');
    const check = runs.findIndex((run) => run === 'bash scripts/setup-tools.sh --check');
    const npmCi = runs.findIndex((run) => run === 'npm ci');
    expect(install).toBeGreaterThanOrEqual(0);
    expect(check).toBeGreaterThan(install);
    expect(npmCi).toBeGreaterThan(check);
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
    const packageJson = JSON.parse(
      readFileSync(join(repo, 'package.json'), 'utf8'),
    ) as Record<string, unknown>;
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
  });
});
