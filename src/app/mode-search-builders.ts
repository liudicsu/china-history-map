import { buildExploreSearch } from './useAppUrlSync';
import { withCompareParams, withModeParam, withRouteParams, withStoryParams } from '@/map/url';

export function buildStoryEntrySearch(currentSearch: string): string {
  return withRouteParams(
    withCompareParams(withStoryParams(withModeParam(currentSearch, 'story'), null, null), {
      tB: null,
      cmp: null,
      pos: null,
    }),
    { rf: null, rt: null, rmode: null, ry: null },
  );
}

export function buildRouteSearch(currentSearch: string, clearOtherModes = true): string {
  if (!clearOtherModes) {
    return withModeParam(currentSearch, 'route');
  }
  return withCompareParams(withStoryParams(withModeParam(currentSearch, 'route'), null, null), {
    tB: null,
    cmp: null,
    pos: null,
  });
}

export function buildLessonModeSearch(currentSearch: string, clearOtherModes = false): string {
  if (!clearOtherModes) {
    return withModeParam(currentSearch, null);
  }
  return buildExploreSearch(currentSearch);
}
