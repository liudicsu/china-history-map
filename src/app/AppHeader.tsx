import { Suspense } from 'react';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { createRetryableLazy } from '@/app/retryable-lazy';
import type { MobileAppMode } from '@/mobile/layout-model';
import { usePriceCard } from '@/store/price-card';
import { useShortcuts } from '@/store/shortcuts';
import { useTableViews } from '@/store/table-views';
import type { Lesson } from '../../schema/lesson';

const LessonMenu = createRetryableLazy(() =>
  import('@/learn/LessonMenu').then((m) => ({ default: m.LessonMenu })),
);
const MobileHeaderTools = createRetryableLazy(() =>
  import('@/mobile/MobileHeaderTools').then((m) => ({ default: m.MobileHeaderTools })),
);

export type DesktopAppMode = 'explore' | 'story' | 'compare' | 'route';

const DESKTOP_MODE_OPTIONS: ReadonlyArray<{
  id: DesktopAppMode;
  label: string;
}> = [
  { id: 'explore', label: '探索' },
  { id: 'story', label: '专题' },
  { id: 'compare', label: '对比' },
  { id: 'route', label: '路线' },
];

export interface AppHeaderProps {
  lessons: Lesson[];
  activeId: string | null;
  loading: boolean;
  error: string | null;
  desktopMode: DesktopAppMode;
  mobileMode: MobileAppMode;
  isMobile: boolean;
  onOpenLesson: (id: string) => void;
  onDesktopMode: (mode: DesktopAppMode) => void;
  onMobileMode: (mode: MobileAppMode) => void;
  onOpenSearch: () => void;
}

export function AppHeader({
  lessons,
  activeId,
  loading,
  error,
  desktopMode,
  mobileMode,
  isMobile,
  onOpenLesson,
  onDesktopMode,
  onMobileMode,
  onOpenSearch,
}: AppHeaderProps) {
  const priceCardOpen = usePriceCard((s) => s.open);
  const togglePriceCard = usePriceCard((s) => s.toggleCard);
  const tableViewsOpen = useTableViews((s) => s.open);
  const toggleTableViews = useTableViews((s) => s.toggleOpen);
  const helpOpen = useShortcuts((s) => s.helpOpen);
  const toggleHelp = useShortcuts((s) => s.toggleHelp);

  return (
    <header className="app-header">
      <h1>舆图千年</h1>
      <ErrorBoundary title="课程菜单加载失败" variant="inline">
        <Suspense
          fallback={
            <button type="button" className="lesson-menu-btn" disabled>
              课程
            </button>
          }
        >
          <LessonMenu
            lessons={lessons}
            activeId={activeId}
            onOpen={onOpenLesson}
            loading={loading}
            error={error}
          />
        </Suspense>
      </ErrorBoundary>
      <nav
        className="desktop-mode-switcher"
        data-testid="desktop-mode-switcher"
        aria-label="任务模式切换"
      >
        {DESKTOP_MODE_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            className={desktopMode === opt.id ? 'is-active' : undefined}
            data-testid={`desktop-mode-${opt.id}`}
            aria-pressed={desktopMode === opt.id}
            onClick={() => onDesktopMode(opt.id)}
          >
            {opt.label}
          </button>
        ))}
      </nav>
      <div className="app-header-search">
        <button type="button" data-testid="search-open" onClick={onOpenSearch}>
          搜索
        </button>
        <button
          type="button"
          className="app-header-price-btn"
          data-testid="price-card-open"
          aria-label="打开物价卡与换算器"
          aria-pressed={priceCardOpen}
          onClick={togglePriceCard}
        >
          ¥ 物价
        </button>
        <button
          type="button"
          className="app-header-table-btn"
          data-testid="table-views-open"
          aria-expanded={tableViewsOpen}
          aria-pressed={tableViewsOpen}
          onClick={toggleTableViews}
        >
          表格视图
        </button>
        <button
          type="button"
          className="app-header-help-btn"
          data-testid="shortcut-help-open"
          aria-label="快捷键帮助"
          aria-pressed={helpOpen}
          title="快捷键帮助 (?)"
          onClick={toggleHelp}
        >
          ?
        </button>
        {isMobile ? (
          <ErrorBoundary title="顶栏工具加载失败" variant="inline" resetKey={mobileMode}>
            <Suspense fallback={null}>
              <MobileHeaderTools currentMode={mobileMode} onModeChange={onMobileMode} />
            </Suspense>
          </ErrorBoundary>
        ) : null}
      </div>
    </header>
  );
}
