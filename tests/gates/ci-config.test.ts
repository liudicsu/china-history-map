import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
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

  it('@m0 grants the Pages permissions and verifies the deployed URL', () => {
    const pages = readWorkflow('pages.yml');
    const permissions = pages.permissions;
    expect(isRecord(permissions)).toBe(true);
    if (!isRecord(permissions)) return;

    expect(permissions.pages).toBe('write');
    expect(permissions['id-token']).toBe('write');
    expect(permissions.contents).toBe('read');

    const steps = collectSteps(pages);
    expect(
      steps.some((step) => {
        const run = step.run;
        return (
          typeof run === 'string' &&
          run.includes('curl -sfI') &&
          run.includes(pagesUrl)
        );
      }),
    ).toBe(true);
    expect(
      steps.some(
        (step) => typeof step.uses === 'string' && step.uses.startsWith('actions/deploy-pages'),
      ),
    ).toBe(true);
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

    const engines = packageJson.engines;
    expect(isRecord(engines)).toBe(true);
    if (!isRecord(engines)) return;
    expect(engines.node).toBe('>=22.12');

    const nvmrc = readFileSync(join(repo, '.nvmrc'), 'utf8').trim();
    const match = nvmrc.match(/^v?(\d+)\.(\d+)/);
    expect(match).not.toBeNull();
    if (!match) return;
    const major = Number(match[1]);
    const minor = Number(match[2]);
    expect(major > 22 || (major === 22 && minor >= 12)).toBe(true);
  });
});
