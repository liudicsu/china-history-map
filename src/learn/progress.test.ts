import { describe, expect, it } from 'vitest';
import { PROGRESS_KEY, readProgress, recordAnswer } from './progress';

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
});
