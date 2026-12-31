import { useEffect, useState } from 'react';

export interface ReviewDoubtItem {
  entityId: string;
  type: string;
  rationale: string;
  userNote?: string;
}

/** 面向读者的存疑展示文本：优先返回自然中文 userNote，缺省时回退 rationale。 */
export function getDoubtDisplayText(item: ReviewDoubtItem): string {
  const note = typeof item.userNote === 'string' ? item.userNote.trim() : '';
  return note !== '' ? note : item.rationale;
}

export interface ReviewDoubtBundle {
  version: number;
  count: number;
  items: ReviewDoubtItem[];
}

export const REVIEW_DOUBT_PATH = 'data/core/review-doubt.json';

const EMPTY_MAP: ReadonlyMap<string, ReviewDoubtItem> = new Map();

let inFlightPromise: Promise<ReadonlyMap<string, ReviewDoubtItem>> | null = null;
let cachedMap: ReadonlyMap<string, ReviewDoubtItem> | null = null;

export function indexReviewDoubt(
  bundle: ReviewDoubtBundle | null | undefined,
): ReadonlyMap<string, ReviewDoubtItem> {
  if (!bundle || !Array.isArray(bundle.items)) return EMPTY_MAP;
  const map = new Map<string, ReviewDoubtItem>();
  for (const item of bundle.items) {
    if (!item || typeof item.entityId !== 'string' || item.entityId.trim() === '') continue;
    const userNote =
      typeof item.userNote === 'string' && item.userNote.trim() !== ''
        ? item.userNote.trim()
        : undefined;
    map.set(item.entityId.trim(), {
      entityId: item.entityId.trim(),
      type: typeof item.type === 'string' ? item.type : (item.entityId.split(':')[0] ?? 'unknown'),
      rationale: typeof item.rationale === 'string' ? item.rationale : '',
      ...(userNote ? { userNote } : {}),
    });
  }
  return map;
}

export function loadReviewDoubt(
  baseUrl: string = import.meta.env.BASE_URL,
): Promise<ReadonlyMap<string, ReviewDoubtItem>> {
  if (cachedMap) return Promise.resolve(cachedMap);
  if (inFlightPromise) return inFlightPromise;
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const promise = fetch(`${normalizedBase}${REVIEW_DOUBT_PATH}`)
    .then(async (res) => {
      if (!res.ok) return EMPTY_MAP;
      const json = (await res.json()) as ReviewDoubtBundle;
      if (!json || !Array.isArray(json.items)) return EMPTY_MAP;
      const indexed = indexReviewDoubt(json);
      cachedMap = indexed;
      return indexed;
    })
    .catch(() => EMPTY_MAP)
    .finally(() => {
      inFlightPromise = null;
    });
  inFlightPromise = promise;
  return promise;
}

export function findDoubtForEntity(
  map: ReadonlyMap<string, ReviewDoubtItem>,
  entityId: string | null | undefined,
): ReviewDoubtItem | null {
  if (!entityId) return null;
  return map.get(entityId) ?? null;
}

export function findDoubtForStoryChapter(
  map: ReadonlyMap<string, ReviewDoubtItem>,
  storyId: string,
  chapterId: string,
): ReviewDoubtItem | null {
  return map.get(`story:${storyId}:${chapterId}`) ?? null;
}

export function findDoubtsForStory(
  map: ReadonlyMap<string, ReviewDoubtItem>,
  storyId: string,
): ReviewDoubtItem[] {
  const result: ReviewDoubtItem[] = [];
  const exact = map.get(`story:${storyId}`);
  if (exact) result.push(exact);
  const prefix = `story:${storyId}:`;
  for (const [id, item] of map.entries()) {
    if (id.startsWith(prefix)) result.push(item);
  }
  return result.sort((a, b) => a.entityId.localeCompare(b.entityId));
}

export function useReviewDoubt(
  overrideMap?: ReadonlyMap<string, ReviewDoubtItem>,
): ReadonlyMap<string, ReviewDoubtItem> {
  const [map, setMap] = useState<ReadonlyMap<string, ReviewDoubtItem>>(
    () => overrideMap ?? cachedMap ?? EMPTY_MAP,
  );

  useEffect(() => {
    if (overrideMap) return;
    let alive = true;
    void loadReviewDoubt().then((loaded) => {
      if (alive) setMap(loaded);
    });
    return () => {
      alive = false;
    };
  }, [overrideMap]);

  return overrideMap ?? map;
}

export function resetReviewDoubtCacheForTest(): void {
  inFlightPromise = null;
  cachedMap = null;
}
