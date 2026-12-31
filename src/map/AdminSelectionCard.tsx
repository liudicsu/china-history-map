import { useEffect, useState } from 'react';
import type { AdminSelectionState } from './admin-selection';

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
  const active = selection?.items[selection.activeIndex];
  const [hoverMatch, setHoverMatch] = useState<{
    label: string;
    id: string;
    matched: boolean;
  } | null>(null);

  useEffect(() => {
    const label = active?.label;
    if (!hoverBroadcastId || !label) return;
    let cancelled = false;
    void import('@/charts/hover-broadcast')
      .then(({ labelMatchesHover }) => {
        if (!cancelled) {
          setHoverMatch({
            label,
            id: hoverBroadcastId,
            matched: labelMatchesHover(label, hoverBroadcastId),
          });
        }
      })
      .catch(() => {
        /* optional chart-hover highlight; skip on chunk load failure */
      });
    return () => {
      cancelled = true;
    };
  }, [active?.label, hoverBroadcastId]);

  const isChartHover = Boolean(
    hoverBroadcastId &&
    active?.label &&
    hoverMatch &&
    hoverMatch.label === active.label &&
    hoverMatch.id === hoverBroadcastId &&
    hoverMatch.matched,
  );

  if (!selection && !legendHint) return null;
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
              isChartHover ? 'admin-selection-active is-chart-hover' : 'admin-selection-active'
            }
            data-testid="admin-selection-label"
            data-chart-hover={isChartHover ? '1' : '0'}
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
