import vm from 'node:vm';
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
  collectShellBundleAssets,
  computePrecacheVersion,
  shouldPrecacheAsset,
  type BundleItemLike,
} from '@/offline/precache-manifest';
import { OFFLINE_TERRAIN_REASON, shouldDowngradeTerrainForOffline } from '@/offline/network-status';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { vi } from 'vitest';
import {
  SW_UPDATE_EVENT,
  registerServiceWorker,
  resolveSwRegistrationPaths,
} from '@/offline/register-sw';
import { SwUpdateNotice } from '@/offline/SwUpdateNotice';
import {
  getObsoleteCacheNames,
  isCoreJsonDataPath,
  renderServiceWorkerSource,
  resolveSwCacheNames,
} from '@/offline/sw-template';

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
    expect(list).toContain('data/core/territory-hand.json');
    expect(list).toContain('data/core/stories.json');
    expect(list).toContain('data/core/lessons.json');
    expect(list).toContain('data/core/review-doubt.json');
    expect(list).toContain('build-info.json');
    expect(PRECACHE_DATA_FILES).toContain('data/core/review-doubt.json');

    expect(list).not.toContain('assets/index-abc123.js.map');
    expect(list).not.toContain('data/core/basemap.pmtiles');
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

describe('TR-197 P1-1 SW version isolation, core JSON offline fallback & shell-only precache', () => {
  it('excludes lazy JS chunks and static summary pages from shell precache list', () => {
    const mockBundle: Record<string, BundleItemLike> = {
      'index.html': { type: 'asset', fileName: 'index.html' },
      'build-info.json': { type: 'asset', fileName: 'build-info.json' },
      'assets/index-entry.js': {
        type: 'chunk',
        fileName: 'assets/index-entry.js',
        isEntry: true,
        imports: ['assets/react-vendor.js'],
        viteMetadata: { importedCss: new Set(['assets/index-entry.css']) },
      },
      'assets/react-vendor.js': {
        type: 'chunk',
        fileName: 'assets/react-vendor.js',
        isEntry: false,
        imports: [],
      },
      'assets/index-entry.css': { type: 'asset', fileName: 'assets/index-entry.css' },
      'assets/noto-serif.woff2': { type: 'asset', fileName: 'assets/noto-serif.woff2' },
      // Large lazy chunks & lazy CSS must NOT be precached during install
      'assets/MapView-lazy.js': {
        type: 'chunk',
        fileName: 'assets/MapView-lazy.js',
        isEntry: false,
        imports: ['assets/maplibre-setup-lazy.js'],
        viteMetadata: { importedCss: new Set(['assets/MapView-lazy.css']) },
      },
      'assets/maplibre-setup-lazy.js': {
        type: 'chunk',
        fileName: 'assets/maplibre-setup-lazy.js',
        isEntry: false,
      },
      'assets/normalize-huge.js': {
        type: 'chunk',
        fileName: 'assets/normalize-huge.js',
        isEntry: false,
      },
      'assets/MapView-lazy.css': { type: 'asset', fileName: 'assets/MapView-lazy.css' },
      // Static pages & pmtiles must NEVER enter precache
      'place/hangzhou/index.html': { type: 'asset', fileName: 'place/hangzhou/index.html' },
      'regime/northern-song/index.html': {
        type: 'asset',
        fileName: 'regime/northern-song/index.html',
      },
      'story/bian-river/index.html': { type: 'asset', fileName: 'story/bian-river/index.html' },
      'sitemap.xml': { type: 'asset', fileName: 'sitemap.xml' },
      'data/core/basemap.pmtiles': { type: 'asset', fileName: 'data/core/basemap.pmtiles' },
    };

    const shellAssets = collectShellBundleAssets(mockBundle);
    const precache = buildPrecacheList(shellAssets, PRECACHE_DATA_FILES);

    expect(precache).toContain('index.html');
    expect(precache).toContain('assets/index-entry.js');
    expect(precache).toContain('assets/react-vendor.js');
    expect(precache).toContain('assets/index-entry.css');
    expect(precache).toContain('assets/noto-serif.woff2');
    expect(precache).toContain('data/core/territory-hand.json');

    expect(precache).not.toContain('assets/MapView-lazy.js');
    expect(precache).not.toContain('assets/maplibre-setup-lazy.js');
    expect(precache).not.toContain('assets/normalize-huge.js');
    expect(precache).not.toContain('assets/MapView-lazy.css');
    expect(precache).not.toContain('place/hangzhou/index.html');
    expect(precache).not.toContain('regime/northern-song/index.html');
    expect(precache).not.toContain('story/bian-river/index.html');
    expect(precache).not.toContain('sitemap.xml');
    expect(precache).not.toContain('data/core/basemap.pmtiles');
  });

  it('versions PMTiles and core data caches and purges obsolete versions including legacy v1', () => {
    const names = resolveSwCacheNames('chm-v1-abc12345-deadbeef');
    expect(names.precache).toBe('chm-precache-chm-v1-abc12345-deadbeef');
    expect(names.coreData).toBe('chm-core-data-chm-v1-abc12345-deadbeef');
    expect(names.pmtiles).toBe('chm-pmtiles-chm-v1-abc12345-deadbeef');
    expect(names.pmtilesMeta).toBe('chm-pmtiles-meta-chm-v1-abc12345-deadbeef');

    const obsolete = getObsoleteCacheNames(
      [
        'chm-precache-chm-v1-old00000-00000000',
        'chm-core-data-chm-v1-old00000-00000000',
        'chm-pmtiles-v1',
        'chm-pmtiles-meta-v1',
        'chm-pmtiles-chm-v1-old00000-00000000',
        'chm-pmtiles-meta-chm-v1-old00000-00000000',
        names.precache,
        names.coreData,
        names.pmtiles,
        names.pmtilesMeta,
        'unrelated-external-cache',
      ],
      'chm-v1-abc12345-deadbeef',
    );

    expect(obsolete.sort()).toEqual([
      'chm-core-data-chm-v1-old00000-00000000',
      'chm-pmtiles-chm-v1-old00000-00000000',
      'chm-pmtiles-meta-chm-v1-old00000-00000000',
      'chm-pmtiles-meta-v1',
      'chm-pmtiles-v1',
      'chm-precache-chm-v1-old00000-00000000',
    ]);
  });

  it('matches core JSON runtime files while strictly excluding .pmtiles', () => {
    expect(isCoreJsonDataPath('data/core/territory-hand.json')).toBe(true);
    expect(isCoreJsonDataPath('data/core/stories.json')).toBe(true);
    expect(isCoreJsonDataPath('data/core/lessons.json')).toBe(true);
    expect(isCoreJsonDataPath('data/admin/unit-index.json')).toBe(true);
    expect(isCoreJsonDataPath('data/econ-nc/prices.json')).toBe(true);

    expect(isCoreJsonDataPath('data/core/basemap.pmtiles')).toBe(false);
    expect(isCoreJsonDataPath('data/dem/dem-cn-z7.pmtiles')).toBe(false);
    expect(isCoreJsonDataPath('place/hangzhou/index.html')).toBe(false);
  });

  it('executes generated SW activate and fetch handlers for version purge and core JSON Network-First fallback', async () => {
    const version = 'chm-v1-99999999-12345678';
    const swCode = renderServiceWorkerSource({
      version,
      precacheUrls: ['./', 'index.html', 'data/core/territory-hand.json'],
    });

    const store = new Map<string, Map<string, Response>>();
    const ensureCache = (name: string) => {
      let bucket = store.get(name);
      if (!bucket) {
        bucket = new Map<string, Response>();
        store.set(name, bucket);
      }
      return {
        async match(key: string | Request) {
          const k = typeof key === 'string' ? key : key.url;
          const hit = bucket!.get(k);
          return hit ? hit.clone() : undefined;
        },
        async put(key: string | Request, value: Response) {
          const k = typeof key === 'string' ? key : key.url;
          bucket!.set(k, value.clone());
        },
        async delete(key: string | Request) {
          const k = typeof key === 'string' ? key : key.url;
          return bucket!.delete(k);
        },
      };
    };

    // Seed obsolete caches including legacy unversioned PMTiles v1
    ensureCache('chm-pmtiles-v1');
    ensureCache('chm-pmtiles-meta-v1');
    ensureCache('chm-pmtiles-chm-v1-older');
    ensureCache('chm-core-data-chm-v1-older');
    ensureCache('chm-precache-chm-v1-older');
    ensureCache('external-keep');

    const mockCaches = {
      async open(name: string) {
        return ensureCache(name);
      },
      async keys() {
        return Array.from(store.keys());
      },
      async delete(name: string) {
        return store.delete(name);
      },
    };

    let fetchOnline = true;
    let onlinePayload = JSON.stringify({ version: 'online-v2' });
    const mockFetch = async () => {
      if (!fetchOnline) {
        throw new TypeError('Network offline');
      }
      return new Response(onlinePayload, {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    };

    const listeners = new Map<string, (event: unknown) => void>();
    const mockSelf = {
      location: {
        origin: 'https://liudicsu.github.io',
        href: 'https://liudicsu.github.io/china-history-map/sw.js',
      },
      registration: {
        scope: 'https://liudicsu.github.io/china-history-map/',
      },
      clients: {
        claim: async () => undefined,
      },
      skipWaiting: async () => undefined,
      addEventListener(type: string, fn: (event: unknown) => void) {
        listeners.set(type, fn);
      },
    };

    const runSw = new Function('self', 'caches', 'fetch', swCode) as (
      s: unknown,
      c: unknown,
      f: unknown,
    ) => void;
    runSw(mockSelf, mockCaches, mockFetch);

    // 1. Trigger activate -> obsolete caches purged
    let activatePromise: Promise<unknown> = Promise.resolve();
    listeners.get('activate')?.({
      waitUntil(p: Promise<unknown>) {
        activatePromise = p;
      },
    });
    await activatePromise;

    const remainingKeys = await mockCaches.keys();
    expect(remainingKeys).not.toContain('chm-pmtiles-v1');
    expect(remainingKeys).not.toContain('chm-pmtiles-meta-v1');
    expect(remainingKeys).not.toContain('chm-pmtiles-chm-v1-older');
    expect(remainingKeys).not.toContain('chm-core-data-chm-v1-older');
    expect(remainingKeys).not.toContain('chm-precache-chm-v1-older');
    expect(remainingKeys).toContain('external-keep');

    // 2. Online fetch for data/core/territory-hand.json -> Network-First & writes versioned core cache
    const coreReq = new Request(
      'https://liudicsu.github.io/china-history-map/data/core/territory-hand.json',
      { method: 'GET' },
    );
    let responsePromise: Promise<Response> | null = null;
    listeners.get('fetch')?.({
      request: coreReq,
      respondWith(p: Promise<Response>) {
        responsePromise = p;
      },
    });
    expect(responsePromise).not.toBeNull();
    const onlineRes = await responsePromise!;
    expect(onlineRes.status).toBe(200);
    expect(await onlineRes.json()).toEqual({ version: 'online-v2' });
    expect(await mockCaches.keys()).toContain(`chm-core-data-${version}`);

    // 3. Offline fetch -> Cache-Fallback returns cached JSON instead of failing
    fetchOnline = false;
    onlinePayload = JSON.stringify({ version: 'should-not-be-used' });
    responsePromise = null;
    listeners.get('fetch')?.({
      request: coreReq,
      respondWith(p: Promise<Response>) {
        responsePromise = p;
      },
    });
    const offlineRes = await responsePromise!;
    expect(offlineRes.status).toBe(200);
    expect(await offlineRes.json()).toEqual({ version: 'online-v2' });
  });
});

describe('TR-207 P1-3: handlePmtilesFetch 503 fallback & SW upgrade-only notice', () => {
  function instantiateSwFetchHandler(fetchImpl: (req: Request) => Promise<Response>) {
    const src = renderServiceWorkerSource({
      version: 'chm-v1-tr207-test',
      precacheUrls: ['./', 'index.html'],
    });
    const cacheStores = new Map<string, Map<string, Response>>();
    const putCalls: Array<{ cacheName: string; key: string; status: number }> = [];
    const getStore = (name: string) => {
      let s = cacheStores.get(name);
      if (!s) {
        s = new Map();
        cacheStores.set(name, s);
      }
      return s;
    };
    const cachesMock = {
      async open(name: string) {
        const store = getStore(name);
        return {
          async match(key: string) {
            return store.get(typeof key === 'string' ? key : String(key));
          },
          async put(key: string, resp: Response) {
            putCalls.push({ cacheName: name, key: String(key), status: resp.status });
            store.set(String(key), resp);
          },
          async delete(key: string) {
            return store.delete(String(key));
          },
          async addAll() {
            return undefined;
          },
        };
      },
      async keys() {
        return Array.from(cacheStores.keys());
      },
      async delete(name: string) {
        return cacheStores.delete(name);
      },
    };

    const listeners = new Map<string, (event: unknown) => void>();
    const selfMock = {
      registration: { scope: 'https://example.test/china-history-map/' },
      location: {
        origin: 'https://example.test',
        href: 'https://example.test/china-history-map/sw.js',
      },
      addEventListener(type: string, fn: (event: unknown) => void) {
        listeners.set(type, fn);
      },
      skipWaiting: async () => undefined,
      clients: { claim: async () => undefined },
    };

    const runner = new Function(
      'self',
      'caches',
      'fetch',
      'Response',
      'Headers',
      'Request',
      'URL',
      src,
    );
    runner(selfMock, cachesMock, fetchImpl, Response, Headers, Request, URL);

    return {
      putCalls,
      async dispatchFetch(request: Request): Promise<Response> {
        let promised: Promise<Response> | null = null;
        const listener = listeners.get('fetch');
        if (!listener) throw new Error('SW did not register fetch listener');
        listener({
          request,
          respondWith(p: Promise<Response>) {
            promised = p;
          },
        });
        if (!promised) throw new Error('SW did not call respondWith');
        return promised;
      },
    };
  }

  it('returns 503 Offline and does not cache error when uncached PMTiles fetch rejects', async () => {
    const sw = instantiateSwFetchHandler(async () => {
      throw new TypeError('Failed to fetch');
    });

    const req = new Request('https://example.test/china-history-map/data/core/basemap.pmtiles', {
      method: 'GET',
      headers: { range: 'bytes=0-1023' },
    });
    const res = await sw.dispatchFetch(req);
    expect(res.status).toBe(503);
    expect(sw.putCalls).toHaveLength(0);
  });

  it('returns 503 Offline and does not cache when upstream body stream rejects mid-read', async () => {
    const brokenResponse = {
      status: 206,
      statusText: 'Partial Content',
      headers: new Headers({ 'content-range': 'bytes 0-15/100' }),
      arrayBuffer: async () => {
        throw new Error('stream aborted');
      },
    } as unknown as Response;

    const sw = instantiateSwFetchHandler(async () => brokenResponse);
    const req = new Request('https://example.test/china-history-map/data/core/basemap.pmtiles', {
      method: 'GET',
      headers: { range: 'bytes=0-15' },
    });
    const res = await sw.dispatchFetch(req);
    expect(res.status).toBe(503);
    expect(sw.putCalls).toHaveLength(0);
  });

  function setupMockSwEnv(initialController: ServiceWorker | null) {
    const reloadSpy = vi.fn();
    const dispatchedEvents: string[] = [];
    type Listener = { fn: () => void; once: boolean };
    const swListeners = new Map<string, Listener[]>();
    const registration = {
      active: initialController,
      installing: null,
      addEventListener: vi.fn(),
    } as unknown as ServiceWorkerRegistration;

    const swContainer = {
      controller: initialController,
      register: vi.fn(async () => registration),
      addEventListener: vi.fn(
        (type: string, fn: () => void, options?: boolean | { once?: boolean }) => {
          const once = typeof options === 'object' && options !== null && options.once === true;
          const list = swListeners.get(type) ?? [];
          list.push({ fn, once });
          swListeners.set(type, list);
        },
      ),
      removeEventListener: vi.fn((type: string, fn: () => void) => {
        const list = swListeners.get(type) ?? [];
        swListeners.set(
          type,
          list.filter((entry) => entry.fn !== fn),
        );
      }),
    };

    vi.stubGlobal('window', {
      location: { origin: 'https://example.test', reload: reloadSpy },
      dispatchEvent: (ev: { type?: string }) => {
        if (ev?.type) dispatchedEvents.push(ev.type);
        return true;
      },
    });
    vi.stubGlobal('navigator', { serviceWorker: swContainer });

    return {
      reloadSpy,
      dispatchedEvents,
      triggerControllerChange(nextController: ServiceWorker) {
        swContainer.controller = nextController;
        for (const entry of [...(swListeners.get('controllerchange') ?? [])]) {
          if (entry.once) {
            swListeners.set(
              'controllerchange',
              (swListeners.get('controllerchange') ?? []).filter((item) => item !== entry),
            );
          }
          entry.fn();
        }
      },
    };
  }

  it('does NOT fire upgrade notice on first install, and fires dismissible notice only on upgrade without forced reload', async () => {
    try {
      // Case 1: First install (no prior controller) -> NO upgrade notice
      const firstInstall = setupMockSwEnv(null);
      const onFirstUpdate = vi.fn();
      await registerServiceWorker({
        isProd: true,
        origin: 'https://example.test',
        onUpdateAvailable: onFirstUpdate,
      });
      firstInstall.triggerControllerChange({ postMessage: vi.fn() } as unknown as ServiceWorker);
      expect(onFirstUpdate).not.toHaveBeenCalled();
      expect(firstInstall.dispatchedEvents).toHaveLength(0);
      expect(firstInstall.reloadSpy).not.toHaveBeenCalled();

      // Case 2: Version upgrade (prior controller exists) -> fires notice once, never auto-reloads
      const upgradeEnv = setupMockSwEnv({ postMessage: vi.fn() } as unknown as ServiceWorker);
      const onUpgrade = vi.fn();
      await registerServiceWorker({
        isProd: true,
        origin: 'https://example.test',
        onUpdateAvailable: onUpgrade,
      });
      upgradeEnv.triggerControllerChange({ postMessage: vi.fn() } as unknown as ServiceWorker);
      expect(onUpgrade).toHaveBeenCalledTimes(1);
      expect(upgradeEnv.dispatchedEvents).toEqual([SW_UPDATE_EVENT]);
      expect(upgradeEnv.reloadSpy).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('notifies once for a same-session upgrade after first install controllerchange', async () => {
    try {
      const env = setupMockSwEnv(null);
      const onUpdateAvailable = vi.fn();
      await registerServiceWorker({
        isProd: true,
        origin: 'https://example.test',
        onUpdateAvailable,
      });

      const firstWorker = { postMessage: vi.fn() } as unknown as ServiceWorker;
      env.triggerControllerChange(firstWorker);
      expect(onUpdateAvailable).not.toHaveBeenCalled();
      expect(env.dispatchedEvents).toHaveLength(0);

      const upgradedWorker = { postMessage: vi.fn() } as unknown as ServiceWorker;
      env.triggerControllerChange(upgradedWorker);
      expect(onUpdateAvailable).toHaveBeenCalledTimes(1);
      expect(env.dispatchedEvents).toEqual([SW_UPDATE_EVENT]);
      expect(env.reloadSpy).not.toHaveBeenCalled();

      env.triggerControllerChange({ postMessage: vi.fn() } as unknown as ServiceWorker);
      expect(onUpdateAvailable).toHaveBeenCalledTimes(1);
      expect(env.dispatchedEvents).toEqual([SW_UPDATE_EVENT]);
      expect(env.reloadSpy).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('SwUpdateNotice renders hidden by default and shows reload + dismiss buttons when visible', () => {
    const hiddenHtml = renderToStaticMarkup(createElement(SwUpdateNotice));
    expect(hiddenHtml).toBe('');

    const visibleHtml = renderToStaticMarkup(
      createElement(SwUpdateNotice, { initialVisible: true }),
    );
    expect(visibleHtml).toContain('data-testid="sw-update-notice"');
    expect(visibleHtml).toContain('data-testid="sw-update-reload"');
    expect(visibleHtml).toContain('data-testid="sw-update-dismiss"');
    expect(visibleHtml).toContain('站点已更新');
  });
});

describe('TR-212: SW PMTiles VM execution for AbortError, offline 503 & no-store Range fetch', () => {
  function instantiateSwInVm(fetchImpl: (req: Request) => Promise<Response>) {
    const src = renderServiceWorkerSource({
      version: 'chm-v1-tr212-vm',
      precacheUrls: ['./', 'index.html'],
    });
    const cacheStores = new Map<string, Map<string, Response>>();
    const putCalls: Array<{ cacheName: string; key: string; status: number }> = [];
    const getStore = (name: string) => {
      let s = cacheStores.get(name);
      if (!s) {
        s = new Map();
        cacheStores.set(name, s);
      }
      return s;
    };
    const cachesMock = {
      async open(name: string) {
        const store = getStore(name);
        return {
          async match(key: string) {
            return store.get(typeof key === 'string' ? key : String(key));
          },
          async put(key: string, resp: Response) {
            putCalls.push({ cacheName: name, key: String(key), status: resp.status });
            store.set(String(key), resp);
          },
          async delete(key: string) {
            return store.delete(String(key));
          },
          async addAll() {
            return undefined;
          },
        };
      },
      async keys() {
        return Array.from(cacheStores.keys());
      },
      async delete(name: string) {
        return cacheStores.delete(name);
      },
    };

    const listeners = new Map<string, (event: unknown) => void>();
    const selfMock = {
      registration: { scope: 'https://example.test/china-history-map/' },
      location: {
        origin: 'https://example.test',
        href: 'https://example.test/china-history-map/sw.js',
      },
      addEventListener(type: string, fn: (event: unknown) => void) {
        listeners.set(type, fn);
      },
      skipWaiting: async () => undefined,
      clients: { claim: async () => undefined },
    };

    const sandbox = {
      self: selfMock,
      caches: cachesMock,
      fetch: fetchImpl,
      Response,
      Headers,
      Request,
      URL,
      Set,
      Promise,
      Date,
      Number,
      String,
      Array,
      JSON,
      DOMException,
      TypeError,
      Error,
    };
    vm.runInNewContext(src, sandbox, { filename: 'sw.generated.js' });

    return {
      putCalls,
      async dispatchFetch(request: Request): Promise<Response> {
        let promised: Promise<Response> | null = null;
        const listener = listeners.get('fetch');
        if (!listener) throw new Error('SW did not register fetch listener');
        listener({
          request,
          respondWith(p: Promise<Response>) {
            promised = p;
          },
        });
        if (!promised) throw new Error('SW did not call respondWith');
        return promised;
      },
    };
  }

  it('rethrows DOMException AbortError from fetch() without returning 503 or caching', async () => {
    const abortErr = new DOMException('Aborted', 'AbortError');
    const sw = instantiateSwInVm(async () => {
      throw abortErr;
    });

    const req = new Request('https://example.test/china-history-map/data/admin/units.pmtiles', {
      method: 'GET',
      headers: { range: 'bytes=0-1023' },
    });
    await expect(sw.dispatchFetch(req)).rejects.toBe(abortErr);
    expect(sw.putCalls).toHaveLength(0);
  });

  it('rethrows when request.signal.aborted is true even if fetch() throws a non-AbortError', async () => {
    const netErr = new TypeError('Failed to fetch');
    const sw = instantiateSwInVm(async () => {
      throw netErr;
    });

    const controller = new AbortController();
    controller.abort();
    const req = new Request('https://example.test/china-history-map/data/admin/units.pmtiles', {
      method: 'GET',
      headers: { range: 'bytes=1024-2047' },
      signal: controller.signal,
    });
    await expect(sw.dispatchFetch(req)).rejects.toBe(netErr);
    expect(sw.putCalls).toHaveLength(0);
  });

  it('rethrows AbortError from upstream.arrayBuffer() without returning 503 or caching', async () => {
    const bodyAbortErr = new DOMException('Body stream aborted', 'AbortError');
    const sw = instantiateSwInVm(
      async () =>
        ({
          status: 206,
          statusText: 'Partial Content',
          headers: new Headers({ 'content-range': 'bytes 0-15/100' }),
          arrayBuffer: async () => {
            throw bodyAbortErr;
          },
        }) as unknown as Response,
    );

    const req = new Request('https://example.test/china-history-map/data/admin/units.pmtiles', {
      method: 'GET',
      headers: { range: 'bytes=0-15' },
    });
    await expect(sw.dispatchFetch(req)).rejects.toBe(bodyAbortErr);
    expect(sw.putCalls).toHaveLength(0);
  });

  it('returns 503 Offline and writes 0 cache entries for non-aborted network errors', async () => {
    const sw = instantiateSwInVm(async () => {
      throw new TypeError('Failed to fetch');
    });

    const req = new Request('https://example.test/china-history-map/data/admin/units.pmtiles', {
      method: 'GET',
      headers: { range: 'bytes=0-1023' },
    });
    const res = await sw.dispatchFetch(req);
    expect(res.status).toBe(503);
    expect(await res.text()).toBe('Offline');
    expect(sw.putCalls).toHaveLength(0);
  });

  it('issues upstream PMTiles Range fetches with cache: no-store while preserving Range and signal', async () => {
    let seenRequest: Request | null = null;
    const sw = instantiateSwInVm(async (req) => {
      seenRequest = req;
      const bytes = new Uint8Array([1, 2, 3, 4]);
      return new Response(bytes, {
        status: 206,
        statusText: 'Partial Content',
        headers: {
          'content-range': 'bytes 0-3/100',
          'content-type': 'application/octet-stream',
        },
      });
    });

    const controller = new AbortController();
    const req = new Request('https://example.test/china-history-map/data/admin/units.pmtiles', {
      method: 'GET',
      headers: { range: 'bytes=0-3' },
      signal: controller.signal,
    });
    const res = await sw.dispatchFetch(req);
    expect(res.status).toBe(206);
    expect(seenRequest).not.toBeNull();
    expect((seenRequest as unknown as Request).cache).toBe('no-store');
    expect((seenRequest as unknown as Request).headers.get('range')).toBe('bytes=0-3');
    expect((seenRequest as unknown as Request).signal.aborted).toBe(false);
  });
});
