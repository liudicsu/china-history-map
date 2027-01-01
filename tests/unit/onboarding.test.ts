import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  clearOnboardingStatus,
  ONBOARDING_STORAGE_KEY,
  readOnboardingStatus,
  writeOnboardingStatus,
  type StorageLike,
} from '@/onboarding/storage';
import {
  completeOnboarding,
  createInitialOnboardingState,
  getCurrentOnboardingStep,
  nextOnboardingStep,
  ONBOARDING_DEMO_HANGZHOU,
  ONBOARDING_DEMO_STORY_ID,
  ONBOARDING_DEMO_YEAR,
  ONBOARDING_STEPS,
  prevOnboardingStep,
  restartOnboarding,
  skipOnboarding,
} from '@/onboarding/model';
import {
  ALL_EMPTY_STATE_MODES,
  getExamplesForMode,
  MODE_TRY_EXAMPLES,
} from '@/onboarding/examples';
import {
  parseChapterParam,
  parseCompareBYearParam,
  parseCompareSubModeParam,
  parseEntityParam,
  parseModeParam,
  parseStoryParam,
  parseYearParam,
} from '@/map/url';
import { parseRouteParams } from '@/map/url-deferred';
import { resolvePlace } from '@/routes/graph';
import { findRoute } from '@/routes/pathfind';
import type { RouteGraphBundle } from '@/routes/types';
import { MVP_RANGE } from '@/config';

function createMemoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

function createThrowingStorage(errorName: string): StorageLike {
  const makeErr = () => {
    const err = new Error(`${errorName}: storage blocked`);
    err.name = errorName;
    return err;
  };
  return {
    getItem: () => {
      throw makeErr();
    },
    setItem: () => {
      throw makeErr();
    },
    removeItem: () => {
      throw makeErr();
    },
  };
}

describe('M6 6.2 Onboarding state machine & storage', () => {
  it('defines exactly 4 steps matching DESIGN §3.9', () => {
    expect(ONBOARDING_STEPS).toHaveLength(4);
    expect(ONBOARDING_STEPS.map((s) => s.id)).toEqual(['timeline', 'county', 'mode', 'story']);
    expect(ONBOARDING_DEMO_YEAR).toBe(955);
  });

  it('walks through 4 steps, persists completion, and suppresses on next visit', () => {
    const storage = createMemoryStorage();
    let state = createInitialOnboardingState(storage);
    expect(state.active).toBe(true);
    expect(state.stepIndex).toBe(0);
    expect(getCurrentOnboardingStep(state)?.id).toBe('timeline');

    // prev on step 0 is a no-op
    state = prevOnboardingStep(state);
    expect(state.stepIndex).toBe(0);

    state = nextOnboardingStep(state, storage);
    expect(state.stepIndex).toBe(1);
    expect(getCurrentOnboardingStep(state)?.id).toBe('county');

    state = prevOnboardingStep(state);
    expect(state.stepIndex).toBe(0);

    state = nextOnboardingStep(state, storage);
    state = nextOnboardingStep(state, storage);
    expect(state.stepIndex).toBe(2);
    expect(getCurrentOnboardingStep(state)?.id).toBe('mode');

    state = nextOnboardingStep(state, storage);
    expect(state.stepIndex).toBe(3);
    expect(getCurrentOnboardingStep(state)?.id).toBe('story');

    // Finishing last step completes onboarding and persists to storage
    state = nextOnboardingStep(state, storage);
    expect(state.active).toBe(false);
    expect(state.status).toBe('completed');
    expect(getCurrentOnboardingStep(state)).toBeNull();
    expect(storage.data.get(ONBOARDING_STORAGE_KEY)).toBe('completed');

    // Next visit remembers completion
    const nextVisit = createInitialOnboardingState(storage);
    expect(nextVisit.active).toBe(false);
    expect(nextVisit.status).toBe('completed');

    // Restart clears persisted status
    const restarted = restartOnboarding(storage);
    expect(restarted.active).toBe(true);
    expect(restarted.stepIndex).toBe(0);
    expect(readOnboardingStatus(storage)).toBeNull();
  });

  it('persists skip and suppresses on next visit', () => {
    const storage = createMemoryStorage();
    const initial = createInitialOnboardingState(storage);
    const skipped = skipOnboarding(initial, storage);
    expect(skipped.active).toBe(false);
    expect(skipped.status).toBe('skipped');
    expect(storage.data.get(ONBOARDING_STORAGE_KEY)).toBe('skipped');

    const nextVisit = createInitialOnboardingState(storage);
    expect(nextVisit.active).toBe(false);
    expect(nextVisit.status).toBe('skipped');
  });

  it('negative: never throws when localStorage throws SecurityError / QuotaExceededError or is null', () => {
    const secStorage = createThrowingStorage('SecurityError');
    const quotaStorage = createThrowingStorage('QuotaExceededError');

    expect(() => readOnboardingStatus(secStorage)).not.toThrow();
    expect(readOnboardingStatus(secStorage)).toBeNull();
    expect(() => writeOnboardingStatus('completed', quotaStorage)).not.toThrow();
    expect(writeOnboardingStatus('completed', quotaStorage)).toBe(false);
    expect(() => clearOnboardingStatus(secStorage)).not.toThrow();
    expect(clearOnboardingStatus(secStorage)).toBe(false);

    // null storage fallback works in memory
    expect(readOnboardingStatus(null)).toBeNull();
    expect(writeOnboardingStatus('skipped', null)).toBe(false);

    let state = createInitialOnboardingState(secStorage);
    expect(state.active).toBe(true);
    state = skipOnboarding(state, quotaStorage);
    expect(state.active).toBe(false);
    expect(state.status).toBe('skipped');

    const completed = completeOnboarding(createInitialOnboardingState(null), null);
    expect(completed.active).toBe(false);
    expect(completed.status).toBe('completed');
  });
});

describe('M6 6.2 Empty-state TryExamples & real data verification', () => {
  const root = process.cwd();
  const unitIndex = JSON.parse(
    readFileSync(join(root, 'public/data/admin/unit-index.json'), 'utf8'),
  ) as { units: Record<string, { name: string; vf: number; vt: number }> };
  const storiesRaw = JSON.parse(
    readFileSync(join(root, 'public/data/core/stories.json'), 'utf8'),
  ) as
    | { stories?: Array<{ id: string; chapters: unknown[] }> }
    | Array<{ id: string; chapters: unknown[] }>;
  const stories = Array.isArray(storiesRaw) ? storiesRaw : (storiesRaw.stories ?? []);
  const storyMap = new Map(stories.map((s) => [s.id, s]));
  const routeGraph = JSON.parse(
    readFileSync(join(root, 'public/data/core/route-graph.json'), 'utf8'),
  ) as RouteGraphBundle;

  it('provides exactly 3 examples per mode across all 4 modes', () => {
    expect(ALL_EMPTY_STATE_MODES).toEqual(['explore', 'story', 'compare', 'route']);
    for (const mode of ALL_EMPTY_STATE_MODES) {
      const list = getExamplesForMode(mode);
      expect(list, `mode ${mode} should have 3 examples`).toHaveLength(3);
      for (const ex of list) {
        expect(ex.mode).toBe(mode);
        expect(ex.href.startsWith('?')).toBe(true);
        expect(ex.label.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('verifies onboarding demo targets exist in real data', () => {
    const hz = unitIndex.units[ONBOARDING_DEMO_HANGZHOU.unitId];
    expect(hz, 'Hangzhou demo unit must exist in unit-index.json').toBeDefined();
    expect(hz!.name).toContain('钱塘');
    expect(ONBOARDING_DEMO_HANGZHOU.year).toBeGreaterThanOrEqual(hz!.vf);
    expect(ONBOARDING_DEMO_HANGZHOU.year).toBeLessThanOrEqual(hz!.vt);
    expect(storyMap.has(ONBOARDING_DEMO_STORY_ID)).toBe(true);
  });

  it('verifies every explore example points to a real unit active in that year', () => {
    for (const ex of MODE_TRY_EXAMPLES.explore) {
      const entityId = parseEntityParam(ex.href);
      const year = parseYearParam(ex.href);
      expect(entityId).toBe(ex.entityId);
      expect(year).toBeGreaterThanOrEqual(MVP_RANGE[0]);
      expect(year).toBeLessThan(MVP_RANGE[1]);
      const unit = entityId ? unitIndex.units[entityId] : undefined;
      expect(unit, `unit ${entityId} must exist in unit-index.json`).toBeDefined();
      expect(year).toBeGreaterThanOrEqual(unit!.vf);
      expect(year).toBeLessThanOrEqual(unit!.vt);
    }
  });

  it('verifies every story example points to a real non-fixture story & valid chapter', () => {
    for (const ex of MODE_TRY_EXAMPLES.story) {
      expect(parseModeParam(ex.href)).toBe('story');
      const storyId = parseStoryParam(ex.href);
      const ch = parseChapterParam(ex.href);
      expect(storyId).toBe(ex.storyId);
      expect(storyId).not.toBe('engine-smoke');
      const story = storyId ? storyMap.get(storyId) : undefined;
      expect(story, `story ${storyId} must exist in stories.json`).toBeDefined();
      expect(ch).toBeGreaterThanOrEqual(1);
      expect(ch!).toBeLessThanOrEqual(story!.chapters.length);
    }
  });

  it('verifies every compare example has valid MVP years and mobile-safe submode', () => {
    for (const ex of MODE_TRY_EXAMPLES.compare) {
      expect(parseModeParam(ex.href)).toBe('compare');
      const yearA = parseYearParam(ex.href);
      const yearB = parseCompareBYearParam(ex.href, yearA);
      const cmp = parseCompareSubModeParam(ex.href);
      expect(yearA).toBeGreaterThanOrEqual(MVP_RANGE[0]);
      expect(yearA).toBeLessThan(MVP_RANGE[1]);
      expect(yearB).toBeGreaterThanOrEqual(MVP_RANGE[0]);
      expect(yearB).toBeLessThan(MVP_RANGE[1]);
      expect(['swipe', 'diff']).toContain(cmp);
    }
  });

  it('verifies every route example resolves in route-graph.json and returns ok=true path', () => {
    for (const ex of MODE_TRY_EXAMPLES.route) {
      expect(parseModeParam(ex.href)).toBe('route');
      const rp = parseRouteParams(ex.href);
      expect(rp.rf).toBeTruthy();
      expect(rp.rt).toBeTruthy();
      expect(rp.rmode).toBeTruthy();
      const year = rp.ry[0] ?? parseYearParam(ex.href);
      const res = findRoute(routeGraph, {
        from: resolvePlace(rp.rf!),
        to: resolvePlace(rp.rt!),
        year,
        traveler: rp.rmode as 'official' | 'grain-barge',
        borderRules: true,
        algorithm: 'astar',
      });
      expect(res.ok, `route ${ex.id} must find a valid path`).toBe(true);
      expect(res.lengthKm).toBeGreaterThan(0);
      expect(res.nodes.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('supports both entity= and sel= query params for deep links', () => {
    expect(parseEntityParam('?entity=unit:hvd_40079')).toBe('unit:hvd_40079');
    expect(parseEntityParam('?sel=unit:hvd_40079')).toBe('unit:hvd_40079');
    expect(parseEntityParam('?sel=bad')).toBeNull();
  });
});
