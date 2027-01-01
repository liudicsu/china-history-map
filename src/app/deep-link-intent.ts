import {
  parseChapterParam,
  parseCompareBYearParam,
  parseComparePosParam,
  parseCompareSubModeParam,
  parseEntityParam,
  parseModeParam,
  parseStoryParam,
  parseViewParams,
  parseYearClampInfo,
  parseYearParam,
  type AppMode,
  type CompareSubMode,
  type ViewParams,
  type YearClampInfo,
} from '@/map/url';
import { normalizeCompareSubModeForViewport } from '@/mobile/viewport';

export interface DeepLinkIntent {
  nextSearch: string;
  nextMode: AppMode | null;
  nextYear: number;
  nextView: ViewParams;
  hasCamera: boolean;
  nextEntity: string | null;
  nextStory: string | null;
  nextChapter: number | null;
  yearClampNotice: YearClampInfo | null;
  compareParams: {
    yearA: number;
    yearB: number;
    cmp: CompareSubMode;
    pos: number;
  } | null;
}

export function parseDeepLinkIntent(
  href: string,
  baseHref: string,
  isMobile: boolean,
): DeepLinkIntent {
  const nextUrl = new URL(href, baseHref);
  const nextSearch = nextUrl.search;
  const nextMode = parseModeParam(nextSearch);
  const nextYear = parseYearParam(nextSearch);
  const nextView = parseViewParams(nextSearch);
  const hasCamera = nextSearch.includes('c=');
  const nextEntity = parseEntityParam(nextSearch);
  const nextStory = parseStoryParam(nextSearch);
  const nextChapter = parseChapterParam(nextSearch);
  const yearClampNotice = parseYearClampInfo(nextSearch);
  const compareParams =
    nextMode === 'compare'
      ? {
          yearA: nextYear,
          yearB: parseCompareBYearParam(nextSearch, nextYear),
          cmp: normalizeCompareSubModeForViewport(parseCompareSubModeParam(nextSearch), isMobile),
          pos: parseComparePosParam(nextSearch),
        }
      : null;

  return {
    nextSearch,
    nextMode,
    nextYear,
    nextView,
    hasCamera,
    nextEntity,
    nextStory,
    nextChapter,
    yearClampNotice,
    compareParams,
  };
}
