import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  exportLearnJson,
  flushLearnState,
  hydrateLearnState,
  importLearnJson,
  LEARN_IDB_NAME,
  LEARN_STATE_KEY,
  PROGRESS_KEY,
  readLessonNote,
  readProgress,
  recordAnswer,
  resetLearnCacheForTests,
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
  // deleteDatabase 之后再清一次缓存，避免排队写入在 delete 后复活旧值
  resetLearnCacheForTests();
  try {
    localStorage.removeItem(PROGRESS_KEY);
    localStorage.removeItem(LEARN_STATE_KEY);
  } catch {
    /* ignore */
  }
}

describe('TR-169 IndexedDB progress / notes / export-import', () => {
  beforeEach(async () => {
    await clearLearnDb();
  });

  it('hydrates empty DB, records answers, keeps notes across hydrate', async () => {
    await hydrateLearnState();
    const quizIds = ['q1', 'q2'];
    recordAnswer('demo', quizIds, 'q1', true);
    writeLessonNote('demo', '笔记甲');
    expect(readLessonNote('demo')).toBe('笔记甲');
    resetLearnCacheForTests();
    await hydrateLearnState();
    expect(readProgress().demo?.answers.q1).toBe(true);
    expect(readLessonNote('demo')).toBe('笔记甲');
  });

  it('export JSON then import restores notes', async () => {
    await hydrateLearnState();
    writeLessonNote('five-dynasties-to-yuan', '五代笔记');
    recordAnswer('five-dynasties-to-yuan', ['q-955-regime'], 'q-955-regime', true);
    const json = exportLearnJson();
    await clearLearnDb();
    await hydrateLearnState();
    expect(readLessonNote('five-dynasties-to-yuan')).toBe('');
    importLearnJson(json);
    expect(readLessonNote('five-dynasties-to-yuan')).toBe('五代笔记');
    expect(readProgress()['five-dynasties-to-yuan']?.answers['q-955-regime']).toBe(true);
  });
});
