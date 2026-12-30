import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveChromePath, validateReleaseDist } from '../../scripts/lhci/run';
import { applyAdminLod } from '../../src/map/admin-units';

interface LhciConfig {
  ci: {
    collect: {
      url: string[];
      startServerCommand: string;
      startServerReadyPattern: string;
      settings?: {
        formFactor?: string;
        preset?: string;
      };
    };
    assert: {
      assertions: Record<string, [string, { minScore: number }]>;
    };
  };
}

const ROOT = resolve(process.cwd());

function loadConfig(file: string): LhciConfig {
  return JSON.parse(readFileSync(join(ROOT, file), 'utf8')) as LhciConfig;
}

describe('M6 6.7 — Lighthouse CI configuration and guards', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it.each([
    ['lighthouserc.json', 'mobile'],
    ['lighthouserc.desktop.json', 'desktop'],
  ])('%s enforces strict M6 6.7 thresholds and covers home + static summary page', (file, kind) => {
    const cfg = loadConfig(file);
    const urls = cfg.ci.collect.url;

    expect(urls.some((u) => u.endsWith('/china-history-map/'))).toBe(true);
    expect(urls.some((u) => u.includes('/china-history-map/regime/northern-song/'))).toBe(true);
    expect(cfg.ci.collect.startServerCommand).toContain('scripts/lhci/serve-dist.ts');
    expect(cfg.ci.collect.startServerReadyPattern).toBe('LHCI_SERVER_READY');

    if (kind === 'mobile') {
      expect(cfg.ci.collect.settings?.formFactor).toBe('mobile');
    } else {
      expect(cfg.ci.collect.settings?.preset).toBe('desktop');
    }

    const assertions = cfg.ci.assert.assertions;
    expect(assertions['categories:performance']).toEqual(['error', { minScore: 0.8 }]);
    expect(assertions['categories:accessibility']).toEqual(['error', { minScore: 0.9 }]);
    expect(assertions['categories:seo']).toEqual(['error', { minScore: 0.9 }]);
  });

  it('.gitignore excludes .lighthouseci/ temporary output', () => {
    const gitignore = readFileSync(join(ROOT, '.gitignore'), 'utf8');
    expect(gitignore).toMatch(/^\.lighthouseci\/?$/m);
  });

  it('validateReleaseDist rejects missing or preview builds and accepts release builds', () => {
    const dir = mkdtempSync(join(tmpdir(), 'chm-lhci-'));
    tempDirs.push(dir);

    expect(validateReleaseDist(dir).ok).toBe(false);

    writeFileSync(join(dir, 'index.html'), '<!doctype html>');
    writeFileSync(join(dir, 'build-info.json'), JSON.stringify({ buildKind: 'preview' }));
    const previewCheck = validateReleaseDist(dir);
    expect(previewCheck.ok).toBe(false);
    expect(previewCheck.reason).toContain('BUILD_KIND=release');

    writeFileSync(join(dir, 'build-info.json'), JSON.stringify({ buildKind: 'release' }));
    expect(validateReleaseDist(dir).ok).toBe(false);

    mkdirSync(join(dir, 'regime', 'northern-song'), { recursive: true });
    writeFileSync(
      join(dir, 'regime', 'northern-song', 'index.html'),
      '<!doctype html><h1>北宋</h1>',
    );
    expect(validateReleaseDist(dir)).toEqual({ ok: true });
  });

  it('resolveChromePath prefers CHROME_PATH when present', async () => {
    const path = await resolveChromePath(
      { CHROME_PATH: '/custom/chrome' },
      (p) => p === '/custom/chrome',
    );
    expect(path).toBe('/custom/chrome');
  });

  it('applyAdminLod skips redundant setLayoutProperty/setPaintProperty calls to prevent idle repaint loops', () => {
    const layoutState = new Map<string, string>();
    const paintState = new Map<string, number>();
    const setLayoutProperty = vi.fn((id: string, prop: string, val: unknown) => {
      if (prop === 'visibility') layoutState.set(id, String(val));
    });
    const setPaintProperty = vi.fn((id: string, prop: string, val: unknown) => {
      if (prop === 'fill-opacity') paintState.set(id, Number(val));
    });
    const mockMap = {
      getLayer: () => ({}),
      getLayoutProperty: (id: string) => layoutState.get(id),
      getPaintProperty: (id: string) => paintState.get(id),
      setLayoutProperty,
      setPaintProperty,
    } as unknown as Parameters<typeof applyAdminLod>[0];

    applyAdminLod(mockMap, 3.5, 'auto');
    const firstLayoutCalls = setLayoutProperty.mock.calls.length;
    const firstPaintCalls = setPaintProperty.mock.calls.length;
    expect(firstLayoutCalls).toBeGreaterThan(0);
    expect(firstPaintCalls).toBeGreaterThan(0);

    // Calling again with identical zoom/level must be a no-op
    applyAdminLod(mockMap, 3.5, 'auto');
    expect(setLayoutProperty.mock.calls.length).toBe(firstLayoutCalls);
    expect(setPaintProperty.mock.calls.length).toBe(firstPaintCalls);
  });
});
