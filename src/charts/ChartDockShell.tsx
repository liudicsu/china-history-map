import { Suspense } from 'react';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { createRetryableLazy } from '@/app/retryable-lazy';
import { useChartDock } from '@/store/chart-dock';
import type { ChartDockProps } from './ChartDock';
import './chart-dock.css';

const LazyChartDock = createRetryableLazy(() =>
  import('./ChartDock').then((m) => ({ default: m.ChartDock })),
);

/**
 * 轻量图表坞外壳（M6 6.5 首屏代码分割）：
 * 关闭态仅渲染展开按钮，不把 d3 / series-model / opencc-js 打入首屏入口包；
 * 展开时按需懒加载完整 ChartDock。
 */
export function ChartDockShell(props: ChartDockProps) {
  const storeOpen = useChartDock((s) => s.open);
  const toggleOpen = useChartDock((s) => s.toggleOpen);
  const open = props.open ?? storeOpen;

  if (!open) {
    return (
      <div className="chart-dock" data-testid="chart-dock" data-open="0">
        <div className="chart-dock-bar">
          <button
            type="button"
            className="chart-dock-toggle"
            data-testid="chart-dock-toggle"
            aria-expanded={false}
            onClick={toggleOpen}
          >
            图表坞▴
          </button>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary
      title="图表坞加载失败"
      variant="overlay"
      resetKey={open ? 'open' : 'closed'}
      onDismiss={toggleOpen}
    >
      <Suspense
        fallback={
          <div className="chart-dock is-open" data-testid="chart-dock" data-open="1">
            <div className="chart-dock-bar">
              <button
                type="button"
                className="chart-dock-toggle"
                data-testid="chart-dock-toggle"
                aria-expanded={true}
                onClick={toggleOpen}
              >
                图表坞▾
              </button>
            </div>
          </div>
        }
      >
        <LazyChartDock {...props} />
      </Suspense>
    </ErrorBoundary>
  );
}
