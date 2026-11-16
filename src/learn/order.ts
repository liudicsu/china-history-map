import type { Lesson } from '../../schema/lesson';

/**
 * TR-98：课程菜单与构建产物都按课程年份 t 升序排列；同年按 id 排，保证顺序稳定。
 * 不改动传入数组。
 */
export function sortLessonsByYear<T extends Pick<Lesson, 't' | 'id'>>(lessons: readonly T[]): T[] {
  return [...lessons].sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
