import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseYearClampInfo, resolveUrlEntitySyncAction } from '@/map/url';
import { clearUnitIndexCache, loadUnitIndex, type UnitIndex } from '@/map/unit-index';
import { clearLookupStoreCache, loadLookupStore } from '@/panels/load-lookup-store';

const VALID_INDEX: UnitIndex = {
  schema: 'unit-index/1',
  units: {
    'u-kaifeng': {
      name: '开封府',
      level: 'r2',
      vf: 960,
      vt: 1127,
      parents: [],
      placeId: 'p-kaifeng',
    },
  },
  places: {
    'p-kaifeng': { name: '开封' },
  },
};

afterEach(() => {
  clearUnitIndexCache();
  clearLookupStoreCache();
  vi.unstubAllGlobals();
});

describe('TR-207 P1-2: popstate EntityPanel & yearClampNotice sync', () => {
  it('closes EntityPanel on popstate to URL without entity=, without falsely closing map-click panel', () => {
    // 1. Deep-link open from URL ?entity=u1
    expect(
      resolveUrlEntitySyncAction({ urlEntityId: 'u1', epochChanged: false, entityOpen: false }),
    ).toEqual({ type: 'open', entityId: 'u1' });

    // 2. Browser back/forward to URL without entity= (urlEpoch incremented) -> close
    expect(
      resolveUrlEntitySyncAction({ urlEntityId: null, epochChanged: true, entityOpen: true }),
    ).toEqual({ type: 'close' });

    // 3. Map click opened panel on URL without urlEpoch change -> MUST NOT close
    expect(
      resolveUrlEntitySyncAction({ urlEntityId: null, epochChanged: false, entityOpen: true }),
    ).toEqual({ type: 'noop' });

    // 4. Popstate to URL without entity= when panel already closed -> noop
    expect(
      resolveUrlEntitySyncAction({ urlEntityId: null, epochChanged: true, entityOpen: false }),
    ).toEqual({ type: 'noop' });

    // 5. Popstate forward to ?entity=u2 -> open u2
    expect(
      resolveUrlEntitySyncAction({ urlEntityId: 'u2', epochChanged: true, entityOpen: false }),
    ).toEqual({ type: 'open', entityId: 'u2' });
  });

  it('recomputes yearClampNotice cleanly across popstate transitions', () => {
    expect(parseYearClampInfo('?t=1111')).toBeNull();
    expect(parseYearClampInfo('?t=800')).toEqual({
      requestedYear: 800,
      clampedYear: 907,
    });
    expect(parseYearClampInfo('?t=1500')).toEqual({
      requestedYear: 1500,
      clampedYear: 1368,
    });
    expect(parseYearClampInfo('')).toBeNull();
  });

  it('App.tsx and useAppUrlSync.ts wire onPop yearClampNotice refresh and .catch() on loadLookupStore/loadUnitIndex', () => {
    const appSrc = readFileSync(join(process.cwd(), 'src/app/App.tsx'), 'utf8');
    const urlSyncSrc = readFileSync(join(process.cwd(), 'src/app/useAppUrlSync.ts'), 'utf8');
    expect(appSrc).toContain('useAppUrlSync(');
    expect(urlSyncSrc).toContain('parseYearClampInfo(win.location.search)');
    expect(urlSyncSrc).toContain('resolveUrlEntitySyncAction(');
    expect(appSrc).toMatch(/loadLookupStore\(baseHref\)[\s\S]{0,250}\.catch\(/);
    expect(appSrc).toMatch(/loadUnitIndex\(baseHref\)[\s\S]{0,350}\.catch\(/);
    expect(appSrc).toContain('clearUnitIndexCache(baseHref)');
    expect(appSrc).toContain('clearLookupStoreCache(baseHref)');
  });
});

describe('TR-207 P1-2: loadUnitIndex & loadLookupStore failure eviction and retry', () => {
  it('loadUnitIndex evicts failed promise on network error and succeeds on retry', async () => {
    let calls = 0;
    const fetchMock = vi.fn(async () => {
      calls += 1;
      if (calls === 1) {
        throw new Error('network down');
      }
      return new Response(JSON.stringify(VALID_INDEX), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const baseHref = 'https://example.test/china-history-map/';
    const first = await loadUnitIndex(baseHref);
    expect(first).toBeNull();
    expect(calls).toBe(1);

    // Retry must not reuse cached failed promise
    const second = await loadUnitIndex(baseHref);
    expect(second?.units['u-kaifeng']?.name).toBe('开封府');
    expect(calls).toBe(2);

    // Subsequent call hits cache (no extra fetch)
    const cached = await loadUnitIndex(baseHref);
    expect(cached).toBe(second);
    expect(calls).toBe(2);

    // Explicit clear forces a fresh fetch
    clearUnitIndexCache(baseHref);
    const third = await loadUnitIndex(baseHref);
    expect(third?.units['u-kaifeng']?.name).toBe('开封府');
    expect(calls).toBe(3);
  });

  it('loadLookupStore evicts failed promise on HTTP 503 and succeeds after retry', async () => {
    let unitIndexCalls = 0;
    const fetchMock = vi.fn(async (input: string | URL) => {
      const url = String(input);
      if (url.endsWith('data/admin/unit-index.json')) {
        unitIndexCalls += 1;
        if (unitIndexCalls === 1) {
          return new Response('Service Unavailable', { status: 503 });
        }
        return new Response(JSON.stringify(VALID_INDEX), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response('Not Found', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const baseHref = 'https://example.test/china-history-map/';
    const first = await loadLookupStore(baseHref);
    expect(first).toBeNull();
    expect(unitIndexCalls).toBe(1);

    clearLookupStoreCache(baseHref);
    const second = await loadLookupStore(baseHref);
    expect(second).not.toBeNull();
    expect(unitIndexCalls).toBe(2);
  });
});
