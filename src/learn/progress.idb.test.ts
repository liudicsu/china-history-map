import 'fake-indexeddb/auto';

const memoryLocalStorage = (() => {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
    clear: () => data.clear(),
    get length() {
      return data.size;
    },
    key: (index: number) => [...data.keys()][index] ?? null,
  };
})();
Object.defineProperty(globalThis, 'localStorage', {
  value: memoryLocalStorage,
  configurable: true,
});

import { beforeEach, describe, expect, it } from 'vitest';
import {
  enqueueLearnWriteBarrier,
  flushLearnState,
  hydrateLearnState,
  LEARN_IDB_NAME,
  LEARN_STATE_KEY,
  PROGRESS_KEY,
  readLessonNote,
  readProgress,
  recordAnswer,
  resetLearnCacheForTests,
  resetLessonProgress,
  writeLessonNote,
} from './progress';

async function clearLearnDb(): Promise<void> {
  await flushLearnState();
  resetLearnCacheForTests();
  try {
    localStorage.removeItem(PROGRESS_KEY);
    localStorage.removeItem(LEARN_STATE_KEY);
  } catch {
    /* ignore */
  }
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(LEARN_IDB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('deleteDatabase failed'));
    req.onblocked = () => resolve();
  });
  resetLearnCacheForTests();
  try {
    localStorage.removeItem(PROGRESS_KEY);
    localStorage.removeItem(LEARN_STATE_KEY);
  } catch {
    /* ignore */
  }
}

describe('TR-169 IndexedDB progress durability', () => {
  beforeEach(async () => {
    await clearLearnDb();
  });

  it('keeps note + completion across flush, cache clear, and hydrate', async () => {
    await hydrateLearnState();
    recordAnswer('five-dynasties-to-yuan', ['q-a', 'q-b'], 'q-a', true);
    recordAnswer('five-dynasties-to-yuan', ['q-a', 'q-b'], 'q-b', true);
    writeLessonNote('five-dynasties-to-yuan', '笔记保留');
    await flushLearnState();
    resetLearnCacheForTests();
    await hydrateLearnState();
    expect(readProgress()['five-dynasties-to-yuan']?.completed).toBe(true);
    expect(readLessonNote('five-dynasties-to-yuan')).toBe('笔记保留');
  });

  it('reset clears lesson from LS and IDB; hydrate does not restore it', async () => {
    await hydrateLearnState();
    for (const q of ['q1', 'q2', 'q3']) recordAnswer('chenqiao-960', ['q1', 'q2', 'q3'], q, true);
    recordAnswer('chanyuan-1004', ['q1'], 'q1', true);
    writeLessonNote('chenqiao-960', '应被清除');
    await flushLearnState();
    resetLessonProgress('chenqiao-960');
    await flushLearnState();
    const ls = JSON.parse(localStorage.getItem(LEARN_STATE_KEY) ?? '{}') as {
      progress?: Record<string, unknown>;
      notes?: Record<string, string>;
    };
    expect(ls.progress?.['chenqiao-960']).toBeUndefined();
    expect(ls.notes?.['chenqiao-960']).toBeUndefined();
    expect(ls.progress?.['chanyuan-1004']).toBeTruthy();
    resetLearnCacheForTests();
    await hydrateLearnState();
    expect(readProgress()['chenqiao-960']).toBeUndefined();
    expect(readLessonNote('chenqiao-960')).toBe('');
    expect(readProgress()['chanyuan-1004']?.answers.q1).toBe(true);
  });

  it('stale hydrate does not clobber a newer write started mid-hydrate', async () => {
    await hydrateLearnState();
    writeLessonNote('demo', '旧笔记');
    await flushLearnState();

    let release!: () => void;
    const barrier = new Promise<void>((resolve) => {
      release = resolve;
    });
    enqueueLearnWriteBarrier(barrier);
    const hydrating = hydrateLearnState();
    writeLessonNote('demo', '新笔记');
    recordAnswer('demo', ['q1'], 'q1', true);
    release();
    await hydrating;
    await flushLearnState();

    expect(readLessonNote('demo')).toBe('新笔记');
    expect(readProgress().demo?.answers.q1).toBe(true);

    resetLearnCacheForTests();
    await hydrateLearnState();
    expect(readLessonNote('demo')).toBe('新笔记');
    expect(readProgress().demo?.answers.q1).toBe(true);
  });
});
