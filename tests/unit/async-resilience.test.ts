/**
 * TR-216: Behavioral unit tests for async loader failure recovery (no permanent
 * rejected/empty cache poisoning) and runtime dependency hygiene (opencc-js).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadReviewDoubt, resetReviewDoubtCacheForTest } from '@/data/review-doubt';
import { loadCampaigns, resetCampaignsCacheForTest } from '@/map/campaigns/load';
import { getAdm2BoundariesCached, resetAdm2BoundariesCache } from '@/map/modern-outline-layer';
import { loadWallGeometry, loadWallNarratives, resetWallLoadCacheForTest } from '@/map/walls/load';

const ROOT = resolve(import.meta.dirname, '../..');

function walkTsFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      walkTsFiles(full, out);
    } else if (
      /\.(ts|tsx)$/.test(entry) &&
      !entry.endsWith('.test.ts') &&
      !entry.endsWith('.test.tsx')
    ) {
      out.push(full);
    }
  }
  return out;
}

afterEach(() => {
  vi.restoreAllMocks();
  resetWallLoadCacheForTest();
  resetCampaignsCacheForTest();
  resetReviewDoubtCacheForTest();
  resetAdm2BoundariesCache();
});

describe('TR-216: async loaders clear cache on transient failure and recover on retry', () => {
  it('loadWallNarratives clears rejected promise on 503 and caches subsequent 200', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('Service Unavailable', { status: 503 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            walls: [
              {
                id: 'wall:jin-jiehao-central',
                type: 'wall',
                name: '金界壕中段',
                builder: '金',
                builtFrom: 1192,
                period: '金',
                geomRef: { pkg: 'osm', fid: 1 },
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      );

    await expect(loadWallNarratives()).rejects.toThrow(/HTTP 503/);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const walls = await loadWallNarratives();
    expect(walls).toHaveLength(1);
    expect(walls[0]?.id).toBe('wall:jin-jiehao-central');
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    // Cached on 3rd call
    const cached = await loadWallNarratives();
    expect(cached).toHaveLength(1);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('loadWallGeometry clears rejected promise on network error and caches subsequent 200', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ type: 'FeatureCollection', features: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );

    await expect(loadWallGeometry()).rejects.toThrow(/offline/);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const geom = await loadWallGeometry();
    expect(geom.type).toBe('FeatureCollection');
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    const cached = await loadWallGeometry();
    expect(cached.type).toBe('FeatureCollection');
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('loadCampaigns clears rejected promise on 503 and caches subsequent 200', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('Bad Gateway', { status: 502 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            campaigns: [
              {
                id: 'event:jingkang',
                type: 'event',
                kind: 'campaign',
                name: '靖康之变',
                date: { y: 1127 },
                sides: [],
                steps: [],
                confidence: 'high',
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      );

    await expect(loadCampaigns()).rejects.toThrow(/HTTP 502/);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const list = await loadCampaigns();
    expect(list).toHaveLength(1);
    expect(list[0]?.id).toBe('event:jingkang');
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    const cached = await loadCampaigns();
    expect(cached).toHaveLength(1);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('loadReviewDoubt does not poison cache on 503/offline and recovers on subsequent 200', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('Offline', { status: 503 }))
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            version: 1,
            count: 1,
            items: [
              {
                entityId: 'wall:jin-jiehao-central',
                type: 'wall',
                rationale: '待复核',
                userNote: '该段界壕位置尚待进一步核实。',
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      );

    const first = await loadReviewDoubt('/china-history-map/');
    expect(first.size).toBe(0);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const second = await loadReviewDoubt('/china-history-map/');
    expect(second.size).toBe(0);
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    const third = await loadReviewDoubt('/china-history-map/');
    expect(third.size).toBe(1);
    expect(third.get('wall:jin-jiehao-central')?.userNote).toBe('该段界壕位置尚待进一步核实。');
    expect(fetchSpy).toHaveBeenCalledTimes(3);

    // Cached on 4th call
    const fourth = await loadReviewDoubt('/china-history-map/');
    expect(fourth.size).toBe(1);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it('getAdm2BoundariesCached does not permanently cache null on 503 and recovers on subsequent 200', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('Service Unavailable', { status: 503 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                properties: { shapeID: 'CHN-ADM2-330100' },
                geometry: { type: 'Polygon', coordinates: [] },
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      );

    const first = await getAdm2BoundariesCached('https://example.com/');
    expect(first).toBeNull();
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const second = await getAdm2BoundariesCached('https://example.com/');
    expect(second?.features).toHaveLength(1);
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    const third = await getAdm2BoundariesCached('https://example.com/');
    expect(third?.features).toHaveLength(1);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });
});

describe('TR-216: runtime dependency hygiene', () => {
  it('moves opencc-js out of runtime dependencies into devDependencies and has zero runtime imports in src/', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    expect(pkg.dependencies?.['opencc-js']).toBeUndefined();
    expect(pkg.devDependencies?.['opencc-js']).toBeTruthy();

    const srcFiles = walkTsFiles(join(ROOT, 'src'));
    for (const file of srcFiles) {
      const content = readFileSync(file, 'utf8');
      expect(content, file).not.toMatch(
        /from\s+['"]opencc-js['"]|import\s*\(\s*['"]opencc-js['"]\s*\)/,
      );
    }
  });
});
