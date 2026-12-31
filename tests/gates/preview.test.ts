import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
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

interface BuildInfo {
  node: string;
  commit: string;
  buildKind: string;
}

describe('@m0 preview build gate', () => {
  let tmpRoot = '';
  let previewHtml = '';
  let releaseHtml = '';
  let previewInfo: BuildInfo | undefined;
  let releaseInfo: BuildInfo | undefined;

  beforeAll(() => {
    tmpRoot = mkdtempSync(join(tmpdir(), 'china-history-map-preview-'));
    const previewDir = join(tmpRoot, 'preview');
    const releaseDir = join(tmpRoot, 'release');

    build(previewDir);
    build(releaseDir, 'release');

    previewHtml = readFileSync(join(previewDir, 'index.html'), 'utf8');
    previewInfo = JSON.parse(
      readFileSync(join(previewDir, 'build-info.json'), 'utf8'),
    ) as BuildInfo;
    releaseInfo = JSON.parse(
      readFileSync(join(releaseDir, 'build-info.json'), 'utf8'),
    ) as BuildInfo;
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

  it('@m0 both builds write dist/build-info.json with node, commit and buildKind', () => {
    expect(previewInfo?.node).toBe(process.version);
    expect(releaseInfo?.node).toBe(process.version);
    expect(previewInfo?.commit).toMatch(/^([0-9a-f]{40}|unknown)$/);
    expect(previewInfo?.buildKind).toBe('preview');
    expect(releaseInfo?.buildKind).toBe('release');
  });

  it('@m0 release build emits review-summary.json but preview does not', () => {
    const summaryPath = join(tmpRoot, 'release', 'review-summary.json');
    expect(existsSync(summaryPath)).toBe(true);
    expect(existsSync(join(tmpRoot, 'preview', 'review-summary.json'))).toBe(false);

    const summary = JSON.parse(readFileSync(summaryPath, 'utf8')) as Record<string, unknown>;
    expect(summary.generatedBy).toBe('scripts/validate/review.ts');
    expect(typeof summary.entities).toBe('number');
    expect(typeof summary.coverage).toBe('number');
  });

  it('emits robots.txt (release with Sitemap, preview with Disallow) and lightweight favicon.svg', () => {
    const releaseRobots = readFileSync(join(tmpRoot, 'release', 'robots.txt'), 'utf8');
    const previewRobots = readFileSync(join(tmpRoot, 'preview', 'robots.txt'), 'utf8');
    expect(releaseRobots).toContain('User-agent: *');
    expect(releaseRobots).toContain('Allow: /');
    expect(releaseRobots).toContain(
      'Sitemap: https://liudicsu.github.io/china-history-map/sitemap.xml',
    );
    expect(previewRobots).toContain('User-agent: *');
    expect(previewRobots).toContain('Disallow: /');

    for (const dir of ['preview', 'release']) {
      const svgPath = join(tmpRoot, dir, 'favicon.svg');
      expect(existsSync(svgPath)).toBe(true);
      const svg = readFileSync(svgPath, 'utf8');
      expect(svg).toContain('<svg');
      expect(Buffer.byteLength(svg, 'utf8')).toBeLessThan(2048);
    }

    expect(releaseHtml).toContain('href="/china-history-map/favicon.svg"');
    expect(releaseHtml).not.toContain('href="data:,"');
    expect(previewHtml).toContain('href="/china-history-map/favicon.svg"');
  });
});
