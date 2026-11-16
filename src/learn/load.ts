import type { Lesson, LessonsBundle } from '../../schema/lesson';
import { sortLessonsByYear } from './order';

export const LESSONS_PATH = 'data/core/lessons.json';

/** 正常空数组仍表示暂无课程；传输/解析失败必须由界面明确呈现。 */
export async function loadLessons(
  baseHref: string,
  fetchImpl: typeof fetch = fetch,
): Promise<Lesson[]> {
  try {
    const response = await fetchImpl(new URL(LESSONS_PATH, baseHref));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const raw: unknown = await response.json();
    if (
      typeof raw !== 'object' ||
      raw === null ||
      !Array.isArray((raw as Partial<LessonsBundle>).lessons)
    )
      throw new Error('课程数据格式无效');
    return sortLessonsByYear((raw as LessonsBundle).lessons);
  } catch (error) {
    throw new Error(
      `课程加载失败（${LESSONS_PATH}）：${error instanceof Error ? error.message : String(error)}。请检查本地数据后重试。`,
      { cause: error },
    );
  }
}

export function citationUrl(textBasis: string): string | null {
  const match = /^wikisource@(\d+)$/.exec(textBasis);
  return match ? `https://zh.wikisource.org/w/index.php?oldid=${match[1]}` : null;
}
