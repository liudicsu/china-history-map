import type { AdminSelectionState } from './admin-selection';
import { labelMatchesHover } from '@/charts/hover-broadcast';

type Props = {
  selection: AdminSelectionState | null;
  legendHint: string | null;
  onPickIndex: (index: number) => void;
  onClear: () => void;
  onOpenDetail?: (unitId: string) => void;
  /** TR-180 hover broadcast id from the chart dock; matching label is lightly highlighted. */
  hoverBroadcastId?: string | null;
};

export function AdminSelectionCard({
  selection,
  legendHint,
  onPickIndex,
  onClear,
  onOpenDetail,
  hoverBroadcastId = null,
}: Props) {
  if (!selection && !legendHint) return null;
  const active = selection?.items[selection.activeIndex];
  return (
    <aside
      className="admin-selection-card"
      data-testid="admin-selection-card"
      aria-label="政区选择"
    >
      {legendHint ? (
        <div className="admin-legend-hint" data-testid="admin-legend-hint">
          {legendHint}
        </div>
      ) : null}
      {selection && active ? (
        <>
          <div
            className={
              labelMatchesHover(active.label, hoverBroadcastId)
                ? 'admin-selection-active is-chart-hover'
                : 'admin-selection-active'
            }
            data-testid="admin-selection-label"
            data-chart-hover={labelMatchesHover(active.label, hoverBroadcastId) ? '1' : '0'}
          >
            {active.label}
          </div>
          <div className="admin-selection-meta" data-testid="admin-selection-meta">
            <span data-level={active.level}>{levelLabel(active.level)}</span>
            <span className="admin-selection-id">{active.unitId}</span>
          </div>
          {selection.items.length > 1 ? (
            <ul className="admin-selection-overlap" data-testid="admin-selection-overlap">
              <li className="admin-selection-overlap-title">
                此处有 {selection.items.length} 项，可切换：
              </li>
              {selection.items.map((item, i) => (
                <li key={`${item.unitId}-${item.fid}`}>
                  <button
                    type="button"
                    className={i === selection.activeIndex ? 'is-active' : undefined}
                    data-testid={`admin-overlap-${i}`}
                    onClick={() => onPickIndex(i)}
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="admin-selection-hint">再单击上卷上级 · Alt+单击下钻 · 空白取消</p>
          )}
          <div className="admin-selection-actions">
            <button
              type="button"
              className="admin-selection-detail"
              data-testid="admin-selection-detail"
              onClick={() => onOpenDetail?.(active.unitId)}
            >
              详情 ›
            </button>
            <button
              type="button"
              className="admin-selection-clear"
              data-testid="admin-selection-clear"
              onClick={onClear}
            >
              取消选择
            </button>
          </div>
        </>
      ) : null}
    </aside>
  );
}

function levelLabel(level: string): string {
  if (level === 'county') return '县';
  if (level === 'r2') return '州府';
  if (level === 'r1') return '路省';
  return level;
}
