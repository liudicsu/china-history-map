import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import type { Lesson } from '../../schema/lesson';
import { sortLessonsByYear } from './order';

const dir = new URL('../../data-src/lessons/', import.meta.url);
const shipped = readdirSync(dir)
  .filter((name) => name.endsWith('.yaml'))
  .map((name) => parse(readFileSync(new URL(name, dir), 'utf8')) as Lesson);

describe('lesson menu order (TR-98)', () => {
  it('lists the five shipped lessons by year, regardless of file order (TR-99 adds 1279, TR-102 adds 1004)', () => {
    expect(sortLessonsByYear(shipped).map((lesson) => [lesson.t, lesson.id])).toEqual([
      [1004, 'chanyuan-1004'],
      [1111, 'liao-song-xia-1111'],
      [1142, 'song-jin-1142'],
      [1234, 'caizhou-jin-1234'],
      [1279, 'yashan-song-1279'],
    ]);
    expect(sortLessonsByYear([...shipped].reverse()).map((lesson) => lesson.id)).toEqual([
      'chanyuan-1004',
      'liao-song-xia-1111',
      'song-jin-1142',
      'caizhou-jin-1234',
      'yashan-song-1279',
    ]);
  });

  it('breaks ties by id and does not mutate its input', () => {
    const input = [
      { id: 'b', t: 1200 },
      { id: 'a', t: 1200 },
      { id: 'c', t: 1000 },
    ];
    const copy = input.map((item) => ({ ...item }));
    expect(sortLessonsByYear(input).map((item) => item.id)).toEqual(['c', 'a', 'b']);
    expect(input).toEqual(copy);
  });
});
