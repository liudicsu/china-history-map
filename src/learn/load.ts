import type { Lesson, LessonsBundle } from '../../schema/lesson';
import { sortLessonsByYear } from './order';

/** 读取构建产物 data/core/lessons.json（scripts/build/lessons.ts），按年份排序（TR-98）。失败时返回空表。 */
export async function loadLessons(baseHref: string): Promise<Lesson[]> {
  try {
    const response = await fetch(new URL('data/core/lessons.json', baseHref));
    if (!response.ok) return [];
    const bundle = (await response.json()) as Partial<LessonsBundle>;
    return Array.isArray(bundle.lessons) ? sortLessonsByYear(bundle.lessons) : [];
  } catch {
    return [];
  }
}

export function citationUrl(textBasis: string): string | null {
  const match = /^wikisource@(\d+)$/.exec(textBasis);
  return match ? `https://zh.wikisource.org/w/index.php?oldid=${match[1]}` : null;
}
