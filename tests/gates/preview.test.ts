import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const BUILD_TIMEOUT = 180_000;

function build(outDir: string, buildKind?: string) {
  const env = { ...process.env };
  if (buildKind === undefined) {
    delete env.BUILD_KIND;
  } else {
    env.BUILD_KIND = buildKind;
  }

  execFileSync('npx', ['vite', 'build', '--outDir', outDir], {
    cwd: process.cwd(),
    env,
    stdio: 'pipe',
    timeout: BUILD_TIMEOUT,
  });
}

describe('@m0 preview build gate', () => {
  let tmpRoot = '';
  let previewHtml = '';
  let releaseHtml = '';

  beforeAll(() => {
    tmpRoot = mkdtempSync(join(tmpdir(), 'china-history-map-preview-'));
    const previewDir = join(tmpRoot, 'preview');
    const releaseDir = join(tmpRoot, 'release');

    build(previewDir);
    build(releaseDir, 'release');

    previewHtml = readFileSync(join(previewDir, 'index.html'), 'utf8');
    releaseHtml = readFileSync(join(releaseDir, 'index.html'), 'utf8');
  }, BUILD_TIMEOUT * 2);

  afterAll(() => {
    if (tmpRoot) {
      rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('@m0 preview build includes noindex and the development banner', () => {
    expect(previewHtml).toContain('noindex');
    expect(previewHtml).toContain('开发预览');
    expect(previewHtml).toContain('data-testid="preview-banner"');
  });

  it('@m0 release build omits noindex and the development banner', () => {
    expect(releaseHtml).not.toContain('noindex');
    expect(releaseHtml).not.toContain('开发预览');
    expect(releaseHtml).not.toContain('data-testid="preview-banner"');
  });

  it('@m0 both builds include the AI-generated meta tag', () => {
    const meta = '<meta name="ai-generated" content="true" />';
    expect(previewHtml).toContain(meta);
    expect(releaseHtml).toContain(meta);
  });
});
