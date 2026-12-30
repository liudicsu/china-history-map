import { describe, expect, it } from 'vitest';
import {
  PMTILES_LRU_MAX_BYTES,
  createLruState,
  deleteLruEntry,
  putLruEntry,
  touchLruEntry,
} from '@/offline/pmtiles-lru';
import {
  buildPmtilesResponseFromCache,
  isPmtilesUrl,
  normalizePmtilesCacheKey,
  parseByteRange,
  wrapPmtilesResponseForCache,
} from '@/offline/pmtiles-range';
import {
  PRECACHE_DATA_FILES,
  buildPrecacheList,
  computePrecacheVersion,
  shouldPrecacheAsset,
} from '@/offline/precache-manifest';
import { OFFLINE_TERRAIN_REASON, shouldDowngradeTerrainForOffline } from '@/offline/network-status';
import { registerServiceWorker, resolveSwRegistrationPaths } from '@/offline/register-sw';
import { renderServiceWorkerSource } from '@/offline/sw-template';

describe('M6 6.4 PMTiles LRU eviction (200 MB limit)', () => {
  it('enforces exact 200 MB constant', () => {
    expect(PMTILES_LRU_MAX_BYTES).toBe(200 * 1024 * 1024);
  });

  it('evicts least-recently-used entries when total exceeds 200 MB', () => {
    const MB = 1024 * 1024;
    let state = createLruState();

    const r1 = putLruEntry(state, 'chunk-a', 80 * MB, 100);
    expect(r1.accepted).toBe(true);
    expect(r1.evictedKeys).toEqual([]);
    state = r1.state;

    const r2 = putLruEntry(state, 'chunk-b', 80 * MB, 200);
    expect(r2.accepted).toBe(true);
    expect(r2.evictedKeys).toEqual([]);
    state = r2.state;

    // Touch chunk-a so chunk-b becomes least-recently-used
    state = touchLruEntry(state, 'chunk-a', 300);

    // Adding 60 MB pushes total to 220 MB > 200 MB -> must evict chunk-b (not chunk-a)
    const r3 = putLruEntry(state, 'chunk-c', 60 * MB, 400);
    expect(r3.accepted).toBe(true);
    expect(r3.evictedKeys).toEqual(['chunk-b']);
    expect(r3.state.totalBytes).toBe(140 * MB);
    expect(r3.state.entries.map((e) => e.key).sort()).toEqual(['chunk-a', 'chunk-c']);
  });

  it('fits exact 200 MB boundary without eviction and updates size on overwrite', () => {
    const MB = 1024 * 1024;
    let state = createLruState();
    state = putLruEntry(state, 'a', 100 * MB, 10).state;
    const exact = putLruEntry(state, 'b', 100 * MB, 20);
    expect(exact.accepted).toBe(true);
    expect(exact.evictedKeys).toEqual([]);
    expect(exact.state.totalBytes).toBe(200 * MB);

    // Overwrite 'a' with smaller size -> totalBytes reflects replacement, no duplicate count
    const overwritten = putLruEntry(exact.state, 'a', 50 * MB, 30);
    expect(overwritten.accepted).toBe(true);
    expect(overwritten.evictedKeys).toEqual([]);
    expect(overwritten.state.totalBytes).toBe(150 * MB);

    const afterDelete = deleteLruEntry(overwritten.state, 'b');
    expect(afterDelete.totalBytes).toBe(50 * MB);
  });

  it('rejects single entry exceeding 200 MB or invalid sizes without corrupting state (negative)', () => {
    const MB = 1024 * 1024;
    const initial = putLruEntry(createLruState(), 'keep', 10 * MB, 1).state;

    const tooBig = putLruEntry(initial, 'huge', 200 * MB + 1, 2);
    expect(tooBig.accepted).toBe(false);
    expect(tooBig.evictedKeys).toEqual([]);
    expect(tooBig.state).toEqual(initial);

    const negative = putLruEntry(initial, 'neg', -5, 3);
    expect(negative.accepted).toBe(false);
    expect(negative.state).toEqual(initial);

    const nanBytes = putLruEntry(initial, 'nan', Number.NaN, 4);
    expect(nanBytes.accepted).toBe(false);
    expect(nanBytes.state).toEqual(initial);
  });
});

describe('M6 6.4 PMTiles Range key normalization & 200/206 Cache Storage wrapping', () => {
  it('identifies .pmtiles URLs and normalizes cache keys by URL + Range', () => {
    expect(isPmtilesUrl('https://example.com/china-history-map/data/core/basemap.pmtiles')).toBe(
      true,
    );
    expect(isPmtilesUrl('https://example.com/china-history-map/data/eras/eras.json')).toBe(false);

    const k1 = normalizePmtilesCacheKey(
      'https://example.com/china-history-map/data/core/basemap.pmtiles#frag',
      'bytes=0-16383',
    );
    const k2 = normalizePmtilesCacheKey(
      'https://example.com/china-history-map/data/core/basemap.pmtiles',
      'bytes=16384-32767',
    );
    const kFull = normalizePmtilesCacheKey(
      'https://example.com/china-history-map/data/core/basemap.pmtiles',
      null,
    );
    expect(k1).toContain('__chm_range=0-16383');
    expect(k1).not.toContain('#frag');
    expect(k1).not.toBe(k2);
    expect(kFull).not.toContain('__chm_range');
  });

  it('wraps upstream 206 as 200 for Cache.put and re-assembles standard 206 Partial Content', async () => {
    const payload = new Uint8Array([10, 20, 30, 40, 50, 60, 70, 80]);
    const upstream206 = new Response(payload, {
      status: 206,
      headers: {
        'content-type': 'application/octet-stream',
        'content-range': 'bytes 100-107/1000',
        etag: '"abc123"',
      },
    });

    const wrapped = wrapPmtilesResponseForCache(upstream206, payload.buffer, 'bytes=100-107');
    // Must ALWAYS be 200 so Cache.put never throws TypeError on 206
    expect(wrapped.status).toBe(200);
    expect(wrapped.headers.get('x-chm-original-status')).toBe('206');

    const restored = await buildPmtilesResponseFromCache(wrapped.clone(), 'bytes=100-107');
    expect(restored.status).toBe(206);
    expect(restored.headers.get('content-range')).toBe('bytes 100-107/1000');
    expect(restored.headers.get('content-length')).toBe('8');
    expect(restored.headers.get('accept-ranges')).toBe('bytes');
    expect(restored.headers.get('etag')).toBe('"abc123"');
    expect(Array.from(new Uint8Array(await restored.arrayBuffer()))).toEqual([
      10, 20, 30, 40, 50, 60, 70, 80,
    ]);

    // Sub-range slicing from cached entry
    const sub = await buildPmtilesResponseFromCache(wrapped.clone(), 'bytes=102-105');
    expect(sub.status).toBe(206);
    expect(sub.headers.get('content-range')).toBe('bytes 102-105/1000');
    expect(sub.headers.get('content-length')).toBe('4');
    expect(Array.from(new Uint8Array(await sub.arrayBuffer()))).toEqual([30, 40, 50, 60]);
  });

  it('serves 200 OK for non-Range requests and 416 for malformed/out-of-bounds Range (negative)', async () => {
    expect(parseByteRange(null)).toBeNull();
    expect(parseByteRange('bytes=abc-def')).toBeNull();
    expect(parseByteRange('bytes=10-5')).toBeNull();
    expect(parseByteRange('bytes=0-1, 2-3')).toBeNull();
    expect(parseByteRange('bytes=-100')).toBeNull();

    const fullPayload = new Uint8Array([1, 2, 3, 4]);
    const upstream200 = new Response(fullPayload, { status: 200 });
    const wrapped = wrapPmtilesResponseForCache(upstream200, fullPayload.buffer, null);

    const ok200 = await buildPmtilesResponseFromCache(wrapped.clone(), null);
    expect(ok200.status).toBe(200);
    expect(ok200.headers.get('content-length')).toBe('4');
    expect(ok200.headers.get('accept-ranges')).toBe('bytes');

    const badRange = await buildPmtilesResponseFromCache(wrapped.clone(), 'bytes=bad');
    expect(badRange.status).toBe(416);

    const outOfBounds = await buildPmtilesResponseFromCache(wrapped.clone(), 'bytes=10-20');
    expect(outOfBounds.status).toBe(416);
  });
});

describe('M6 6.4 Precache manifest, SW scope, and offline downgrade', () => {
  it('builds precache list with app shell, eras, unit-index, build-info and excludes pmtiles/maps', () => {
    const bundle = [
      'index.html',
      'assets/index-abc123.js',
      'assets/index-abc123.css',
      'assets/noto-serif-subset.woff2',
      'assets/index-abc123.js.map',
      'data/core/basemap.pmtiles',
      'data/core/lessons.json',
      'build-info.json',
      'sw.js',
      'review-summary.json',
    ];
    const list = buildPrecacheList(bundle, PRECACHE_DATA_FILES);

    expect(list).toContain('./');
    expect(list).toContain('index.html');
    expect(list).toContain('assets/index-abc123.js');
    expect(list).toContain('assets/index-abc123.css');
    expect(list).toContain('assets/noto-serif-subset.woff2');
    expect(list).toContain('data/eras/eras.json');
    expect(list).toContain('data/admin/unit-index.json');
    expect(list).toContain('build-info.json');

    expect(list).not.toContain('assets/index-abc123.js.map');
    expect(list).not.toContain('data/core/basemap.pmtiles');
    expect(list).not.toContain('data/core/lessons.json');
    expect(list).not.toContain('sw.js');
    expect(list).not.toContain('review-summary.json');
    expect(shouldPrecacheAsset('data/dem/dem-cn-z7.pmtiles')).toBe(false);

    const v1 = computePrecacheVersion(list, '7923519f56d3');
    const v2 = computePrecacheVersion([...list, 'assets/extra.js'], '7923519f56d3');
    expect(v1).toMatch(/^chm-v1-7923519f-[0-9a-f]{8}$/);
    expect(v1).not.toBe(v2);
  });

  it('scopes SW strictly to base path and skips registration outside prod', async () => {
    const resolved = resolveSwRegistrationPaths(
      '/china-history-map/',
      'https://liudicsu.github.io',
    );
    expect(resolved.scriptUrl).toBe('https://liudicsu.github.io/china-history-map/sw.js');
    expect(resolved.scope).toBe('/china-history-map/');

    const devRes = await registerServiceWorker({ isProd: false });
    expect(devRes).toBeNull();
  });

  it('renders self-contained SW without third-party basemap references', () => {
    const src = renderServiceWorkerSource({
      version: 'chm-v1-test',
      precacheUrls: ['./', 'index.html', 'data/eras/eras.json'],
    });
    expect(src).toContain('chm-v1-test');
    expect(src).toContain(String(PMTILES_LRU_MAX_BYTES));
    expect(src).toContain('data/eras/eras.json');
    expect(src.toLowerCase()).not.toContain('openfreemap');
  });

  it('downgrades 3D terrain when offline and restores when online', () => {
    expect(shouldDowngradeTerrainForOffline(false)).toEqual({
      downgrade: true,
      reason: OFFLINE_TERRAIN_REASON,
    });
    expect(shouldDowngradeTerrainForOffline(true)).toEqual({
      downgrade: false,
      reason: null,
    });
  });
});
