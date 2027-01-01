import type { DesktopAppMode } from '@/app/AppHeader';
import { isCurrentIntent } from '@/app/intent-sequence';
import {
  buildCompareSearch,
  buildExploreSearch,
  buildStorySessionSearch,
} from '@/app/useAppUrlSync';
import {
  buildLessonModeSearch,
  buildRouteSearch,
  buildStoryEntrySearch,
} from '@/app/mode-search-builders';
import { replaceYearInLocation } from '@/map/url';
import type { MobileAppMode } from '@/mobile/layout-model';
import type { OnboardingDemoPayload } from '@/onboarding/OnboardingHost';
import type { ShortcutModeId } from '@/shortcuts/model';
import { useCompareSession } from '@/modes/compare/store';
import { useMapCommands } from '@/store/map-commands';
import type { Lesson } from '../../schema/lesson';
import type { Story } from '../../schema/story';

/**
 * TR-226：模式切换、专题选择与引导演示属于用户交互后才执行的逻辑。
 * 由 App 在首次交互时动态加载，避免这些处理函数及其 URL 构造依赖进入首屏入口。
 */
export interface ModeActionContext {
  year: number;
  isMobile: boolean;
  baseHref: string;
  lessons: readonly Lesson[];
  stories: readonly Story[];
  active: Lesson | null;
  compareActive: boolean;
  storySessionId: string | null;
  closeLesson: () => void;
  closeCompare: () => void;
  closeStorySession: () => void;
  openCompare: (init: { yearA: number; yearB: number; cmp: 'swipe'; pos: number }) => void;
  openStorySession: (storyId: string, chapter: number) => void;
  openLesson: (id: string) => void;
  replaceSearchAndBump: (search: string) => void;
  bumpUrlEpoch: () => void;
  handleOpenEntity: (id: string) => void;
  setMobileDrawerSnap: (snap: 'half') => void;
  setStories: (stories: Story[]) => void;
  setStoriesError: (message: string | null) => void;
  /** TR-234 P2-4：异步专题回调意图序号，防止过期回调覆盖当前态。 */
  intentToken?: number;
}

function isStaleIntent(ctx: ModeActionContext): boolean {
  return ctx.intentToken !== undefined && !isCurrentIntent(ctx.intentToken);
}

export function selectStory(ctx: ModeActionContext, storyId: string): void {
  ctx.setStoriesError(null);
  ctx.openStorySession(storyId, 1);
  ctx.replaceSearchAndBump(buildStorySessionSearch(window.location.search, storyId, 1));
}

export function changeDesktopMode(ctx: ModeActionContext, nextMode: DesktopAppMode): void {
  ctx.closeLesson();
  if (nextMode !== 'compare' && ctx.compareActive) ctx.closeCompare();
  if (ctx.storySessionId) ctx.closeStorySession();

  if (nextMode === 'explore') {
    ctx.replaceSearchAndBump(buildExploreSearch(window.location.search));
    return;
  }
  if (nextMode === 'story') {
    ctx.replaceSearchAndBump(buildStoryEntrySearch(window.location.search));
    return;
  }
  if (nextMode === 'compare') {
    const yearA = ctx.year;
    const yearB = yearA === 1111 ? 1142 : 1111;
    ctx.openCompare({ yearA, yearB, cmp: 'swipe', pos: 0.5 });
    ctx.replaceSearchAndBump(
      buildCompareSearch(window.location.search, { yearB, cmp: 'swipe', pos: 0.5 }),
    );
    return;
  }
  ctx.replaceSearchAndBump(buildRouteSearch(window.location.search, true));
}

export function changeMobileMode(ctx: ModeActionContext, nextMode: MobileAppMode): void {
  if (nextMode === 'explore') {
    ctx.closeLesson();
    if (ctx.compareActive) ctx.closeCompare();
    if (ctx.storySessionId) ctx.closeStorySession();
    ctx.replaceSearchAndBump(buildExploreSearch(window.location.search));
    return;
  }
  if (nextMode === 'compare') {
    ctx.closeLesson();
    if (ctx.storySessionId) ctx.closeStorySession();
    const yearA = ctx.year;
    const yearB = yearA === 1111 ? 1142 : 1111;
    ctx.openCompare({ yearA, yearB, cmp: 'swipe', pos: 0.5 });
    ctx.replaceSearchAndBump(
      buildCompareSearch(window.location.search, { yearB, cmp: 'swipe', pos: 0.5 }),
    );
    return;
  }
  if (nextMode === 'story') {
    ctx.closeLesson();
    if (ctx.compareActive) ctx.closeCompare();
    const activateStory = (firstStory: Story | undefined) => {
      if (!firstStory) {
        ctx.setStoriesError('当前暂无可用专题，请稍后重试。');
        return;
      }
      selectStory(ctx, firstStory.id);
    };
    if (ctx.stories[0]) {
      activateStory(ctx.stories[0]);
    } else {
      ctx.setStoriesError(null);
      void import('@/modes/story/load')
        .then(({ loadStories }) => loadStories(ctx.baseHref))
        .then((loaded) => {
          if (isStaleIntent(ctx)) return;
          ctx.setStories(loaded);
          activateStory(loaded[0]);
        })
        .catch(() => {
          if (isStaleIntent(ctx)) return;
          ctx.setStoriesError('专题数据加载失败，请检查网络或离线缓存后重试。');
        });
    }
    return;
  }
  if (nextMode === 'route') {
    ctx.closeLesson();
    if (ctx.compareActive) ctx.closeCompare();
    if (ctx.storySessionId) ctx.closeStorySession();
    ctx.replaceSearchAndBump(buildRouteSearch(window.location.search, false));
    return;
  }
  if (ctx.compareActive) ctx.closeCompare();
  if (ctx.storySessionId) ctx.closeStorySession();
  ctx.replaceSearchAndBump(buildLessonModeSearch(window.location.search, false));
  if (!ctx.active && ctx.lessons.length > 0) {
    ctx.openLesson(ctx.lessons[0]!.id);
  }
}

export function runOnboardingDemo(ctx: ModeActionContext, payload: OnboardingDemoPayload): void {
  if (payload.kind === 'timeline') {
    useMapCommands.getState().go({ year: payload.year });
    replaceYearInLocation(payload.year);
    ctx.bumpUrlEpoch();
    return;
  }
  if (payload.kind === 'county') {
    if (ctx.compareActive) ctx.closeCompare();
    if (ctx.storySessionId) ctx.closeStorySession();
    useMapCommands.getState().go({
      year: payload.year,
      camera: {
        center: [payload.center[0], payload.center[1]],
        zoom: payload.zoom,
      },
    });
    ctx.handleOpenEntity(payload.unitId);
    if (ctx.isMobile) ctx.setMobileDrawerSnap('half');
    return;
  }
  if (payload.kind === 'mode') {
    if (ctx.storySessionId) ctx.closeStorySession();
    const cmp = 'swipe' as const;
    ctx.openCompare({ yearA: 955, yearB: 1111, cmp, pos: 0.5 });
    ctx.replaceSearchAndBump(
      buildCompareSearch(window.location.search, { yearA: 955, yearB: 1111, cmp, pos: 0.5 }),
    );
    useCompareSession.setState({ guidedDemo: true });
    return;
  }
  if (payload.kind === 'story') {
    if (ctx.compareActive) ctx.closeCompare();
    const openDemoStory = (loaded: Story[]) => {
      const target = loaded.find((s) => s.id === payload.storyId) ?? loaded[0];
      if (!target) {
        ctx.setStoriesError('当前暂无可用专题，请稍后重试。');
        return;
      }
      selectStory(ctx, target.id);
    };
    if (ctx.stories.length > 0) {
      openDemoStory([...ctx.stories]);
    } else {
      ctx.setStoriesError(null);
      void import('@/modes/story/load')
        .then(({ loadStories }) => loadStories(ctx.baseHref))
        .then((loaded) => {
          if (isStaleIntent(ctx)) return;
          ctx.setStories(loaded);
          openDemoStory(loaded);
        })
        .catch(() => {
          if (isStaleIntent(ctx)) return;
          ctx.setStoriesError('专题数据加载失败，请检查网络或离线缓存后重试。');
        });
    }
  }
}

export function switchShortcutMode(ctx: ModeActionContext, nextMode: ShortcutModeId): void {
  if (ctx.isMobile) {
    changeMobileMode(ctx, nextMode);
    return;
  }
  if (nextMode === 'lesson') {
    if (ctx.compareActive) ctx.closeCompare();
    if (ctx.storySessionId) ctx.closeStorySession();
    ctx.replaceSearchAndBump(buildLessonModeSearch(window.location.search, true));
    if (!ctx.active && ctx.lessons.length > 0) {
      ctx.openLesson(ctx.lessons[0]!.id);
    }
    return;
  }
  changeDesktopMode(ctx, nextMode);
}

export function exitModeToExplore(ctx: ModeActionContext): void {
  changeDesktopMode(ctx, 'explore');
}
