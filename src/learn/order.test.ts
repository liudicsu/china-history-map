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
  it('十五课编年（TR-169 907 五代到蒙元居首；TR-119 1215 仍在 1208 与 1227 之间）', () => {
    expect(sortLessonsByYear(shipped).map((lesson) => [lesson.t, lesson.id])).toEqual([
      [907, 'five-dynasties-to-yuan'],
      [960, 'chenqiao-960'],
      [1004, 'chanyuan-1004'],
      [1111, 'liao-song-xia-1111'],
      [1125, 'mieliao-1125'],
      [1127, 'jingkang-1127'],
      [1142, 'song-jin-1142'],
      [1161, 'caishi-1161'],
      [1165, 'longxing-1165'],
      [1208, 'jiading-1208'],
      [1215, 'zhongdu-1215'],
      [1227, 'xia-1227'],
      [1234, 'caizhou-jin-1234'],
      [1276, 'linan-1276'],
      [1279, 'yashan-song-1279'],
    ]);
    expect(sortLessonsByYear([...shipped].reverse()).map((lesson) => lesson.id)).toEqual([
      'five-dynasties-to-yuan',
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
