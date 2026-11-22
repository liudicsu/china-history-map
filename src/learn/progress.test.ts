import { describe, expect, it } from 'vitest';
import { PROGRESS_KEY, readProgress, recordAnswer, resetLessonProgress } from './progress';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    data,
  };
}

const quizIds = ['q1', 'q2', 'q3'];

describe('lesson progress in localStorage (TR-97)', () => {
  it('completes only after every question has been answered correctly', () => {
    const storage = memoryStorage();
    expect(recordAnswer('l', quizIds, 'q1', true, storage).completed).toBe(false);
    expect(recordAnswer('l', quizIds, 'q2', false, storage).completed).toBe(false);
    expect(recordAnswer('l', quizIds, 'q3', true, storage).completed).toBe(false);
    expect(recordAnswer('l', quizIds, 'q2', true, storage).completed).toBe(true);
    expect(readProgress(storage).l).toEqual({
      answers: { q1: true, q2: true, q3: true },
      completed: true,
    });
  });

  it('a later wrong answer does not undo a correct one or completion', () => {
    const storage = memoryStorage();
    for (const id of quizIds) recordAnswer('l', quizIds, id, true, storage);
    const next = recordAnswer('l', quizIds, 'q1', false, storage);
    expect(next.answers.q1).toBe(true);
    expect(next.completed).toBe(true);
  });

  it('ignores corrupt or foreign storage values', () => {
    expect(readProgress(memoryStorage({ [PROGRESS_KEY]: 'not json' }))).toEqual({});
    expect(readProgress(memoryStorage({ [PROGRESS_KEY]: '[1,2]' }))).toEqual({});
    expect(
      readProgress(
        memoryStorage({
          [PROGRESS_KEY]: JSON.stringify({ a: { answers: { q1: 'yes' }, completed: true } }),
        }),
      ),
    ).toEqual({});
    expect(readProgress(null)).toEqual({});
  });

  it('keeps lessons separate', () => {
    const storage = memoryStorage();
    recordAnswer('a', ['q1'], 'q1', true, storage);
    recordAnswer('b', ['q1'], 'q1', false, storage);
    const all = readProgress(storage);
    expect(all.a.completed).toBe(true);
    expect(all.b.completed).toBe(false);
  });

  it('records completion per lesson for the three shipped lessons (TR-98)', () => {
    const storage = memoryStorage();
    const ids = ['liao-song-xia-1111', 'song-jin-1142', 'caizhou-jin-1234'];
    for (const quizId of quizIds) recordAnswer('song-jin-1142', quizIds, quizId, true, storage);
    recordAnswer('caizhou-jin-1234', quizIds, 'q1', true, storage);
    const all = readProgress(storage);
    expect(all['song-jin-1142']).toEqual({
      answers: { q1: true, q2: true, q3: true },
      completed: true,
    });
    expect(all['caizhou-jin-1234']).toEqual({ answers: { q1: true }, completed: false });
    expect(all['liao-song-xia-1111']).toBeUndefined();
    expect(Object.keys(JSON.parse(storage.data.get(PROGRESS_KEY) ?? '{}')).sort()).toEqual(
      ids.filter((id) => id !== 'liao-song-xia-1111').sort(),
    );
  });

  it('records completion per lesson with the fourth lesson added (TR-99)', () => {
    const storage = memoryStorage();
    for (const quizId of quizIds) recordAnswer('yashan-song-1279', quizIds, quizId, true, storage);
    recordAnswer('liao-song-xia-1111', quizIds, 'q2', false, storage);
    const all = readProgress(storage);
    expect(all['yashan-song-1279']).toEqual({
      answers: { q1: true, q2: true, q3: true },
      completed: true,
    });
    expect(all['liao-song-xia-1111']).toEqual({ answers: { q2: false }, completed: false });
    expect(all['song-jin-1142']).toBeUndefined();
    expect(all['caizhou-jin-1234']).toBeUndefined();
  });
});

describe('TR-103/TR-119 fourteen lessons retain independent saved progress', () => {
  const ids = [
    'chenqiao-960',
    'chanyuan-1004',
    'liao-song-xia-1111',
    'mieliao-1125',
    'jingkang-1127',
    'song-jin-1142',
    'caishi-1161',
    'longxing-1165',
    'jiading-1208',
    'zhongdu-1215',
    'xia-1227',
    'caizhou-jin-1234',
    'linan-1276',
    'yashan-song-1279',
  ];
  it('completing 960 preserves all thirteen other lessons and survives a storage reload', () => {
    const storage = memoryStorage();
    ids.slice(1).forEach((id, i) => {
      recordAnswer(id, quizIds, 'q1', i % 2 === 0, storage);
      if (i === 0) for (const q of quizIds) recordAnswer(id, quizIds, q, true, storage);
    });
    const before = readProgress(storage);
    recordAnswer('chenqiao-960', quizIds, 'q1', true, storage);
    recordAnswer('chenqiao-960', quizIds, 'q2', true, storage);
    expect(recordAnswer('chenqiao-960', quizIds, 'q3', false, storage).completed).toBe(false);
    for (const id of ids.slice(1)) expect(readProgress(storage)[id]).toEqual(before[id]);
    expect(recordAnswer('chenqiao-960', quizIds, 'q3', true, storage).completed).toBe(true);
    const reloaded = readProgress(memoryStorage(Object.fromEntries(storage.data)));
    expect(Object.keys(reloaded).sort()).toEqual([...ids].sort());
    expect(reloaded['chenqiao-960']).toEqual({
      answers: { q1: true, q2: true, q3: true },
      completed: true,
    });
    for (const id of ids.slice(1)) expect(reloaded[id]).toEqual(before[id]);
  });
  it('completing each existing lesson cannot complete or answer the new lesson', () => {
    const storage = memoryStorage();
    for (const id of ids.slice(1))
      for (const q of quizIds) recordAnswer(id, quizIds, q, true, storage);
    expect(readProgress(storage)['chenqiao-960']).toBeUndefined();
    expect(recordAnswer('chenqiao-960', quizIds, 'q1', false, storage).completed).toBe(false);
    for (const id of ids.slice(1)) expect(readProgress(storage)[id].completed).toBe(true);
  });
});

describe('TR109 explicit current-lesson reset', () => {
  it('removes only the selected lesson and persists unrelated progress after reload', () => {
    const storage = memoryStorage();
    for (const id of ['current', 'other'])
      for (const q of quizIds) recordAnswer(id, quizIds, q, true, storage);
    const before = readProgress(storage).other;
    resetLessonProgress('current', storage);
    expect(readProgress(memoryStorage(Object.fromEntries(storage.data)))).toEqual({
      other: before,
    });
    expect(recordAnswer('current', quizIds, 'q1', false, storage).completed).toBe(false);
    expect(readProgress(storage).other).toEqual(before);
  });
  it('read/open and later wrong answers never automatically clear completion', () => {
    const storage = memoryStorage();
    for (const q of quizIds) recordAnswer('current', quizIds, q, true, storage);
    const saved = storage.data.get(PROGRESS_KEY);
    readProgress(storage);
    readProgress(storage);
    expect(storage.data.get(PROGRESS_KEY)).toBe(saved);
    expect(recordAnswer('current', quizIds, 'q1', false, storage).completed).toBe(true);
  });
  it('resetting an absent lesson preserves others and tolerates unavailable/corrupt storage', () => {
    const storage = memoryStorage();
    recordAnswer('other', ['q1'], 'q1', true, storage);
    resetLessonProgress('absent', storage);
    expect(readProgress(storage).other.completed).toBe(true);
    expect(() => resetLessonProgress('x', null)).not.toThrow();
    expect(() =>
      resetLessonProgress('x', {
        getItem: () => 'bad json',
        setItem: () => {
          throw new Error('denied');
        },
      }),
    ).not.toThrow();
  });
});
