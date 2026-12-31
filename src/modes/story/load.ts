import type { StoriesBundle, Story } from '../../../schema/story';

export const STORIES_PATH = 'data/core/stories.json';

export async function loadStories(
  baseHref: string,
  fetchImpl: typeof fetch = fetch,
): Promise<Story[]> {
  try {
    const response = await fetchImpl(new URL(STORIES_PATH, baseHref));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const raw: unknown = await response.json();
    if (
      typeof raw !== 'object' ||
      raw === null ||
      !Array.isArray((raw as Partial<StoriesBundle>).stories)
    ) {
      throw new Error('专题数据格式无效');
    }
    return (raw as StoriesBundle).stories;
  } catch (error) {
    throw new Error(
      `专题数据加载失败，请稍后刷新重试（${error instanceof Error ? error.message : String(error)}）。`,
      { cause: error },
    );
  }
}
