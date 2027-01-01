import { useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import {
  DRAWER_SNAPS,
  DRAWER_SNAP_LABELS,
  beginDrawerGesture,
  drawerGestureMoved,
  finishDrawerGesture,
  nextSnapOnHandleClick,
  type DrawerGesture,
  type DrawerSnap,
} from './layout-model';
import { useMobileUi } from '@/store/mobile-ui';
import { levelLabel } from '@/lib/level-label';

type Props = {
  entityOpen: boolean;
  entityTitle: string | null;
  children?: ReactNode;
  onOpenDetail: (unitId: string) => void;
  onCloseAll: () => void;
};

/**
 * DESIGN §14 移动端底部三档抽屉（收起 collapsed / 半屏 half / 全屏 full）。
 * - 轻点地图目标保持 collapsed，展示选中摘要卡；
 * - 点击手柄或上滑/下滑手势在三档间切换；
 * - 半屏/全屏时承载完整 EntityPanel 详情（概览/沿革/隶属/经济/事件/来源）。
 */
export function MobileBottomDrawer({
  entityOpen,
  entityTitle,
  children,
  onOpenDetail,
  onCloseAll,
}: Props) {
  const snap = useMobileUi((s) => s.drawerSnap);
  const setSnap = useMobileUi((s) => s.setDrawerSnap);
  const summary = useMobileUi((s) => s.selectedSummary);
  const multiSelected = useMobileUi((s) => s.multiSelected);
  const clearMultiSelect = useMobileUi((s) => s.clearMultiSelect);

  // 单次手势最多切一档：拖动过程中不切档，只在 pointerup 按总位移判定一次。
  const gestureRef = useRef<DrawerGesture | null>(null);
  const draggedRef = useRef(false);

  const visible = Boolean(entityOpen || summary || multiSelected.length > 0);
  if (!visible) return null;

  const title =
    entityTitle ??
    summary?.label ??
    (multiSelected.length > 0 ? `已多选 ${multiSelected.length} 项` : '选中详情');

  const applySnap = (next: DrawerSnap) => {
    setSnap(next);
    if ((next === 'half' || next === 'full') && !entityOpen && summary) {
      onOpenDetail(summary.unitId);
    }
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    gestureRef.current = beginDrawerGesture(event.clientY, snap);
    draggedRef.current = false;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* capture unsupported */
    }
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!gestureRef.current) return;
    if (drawerGestureMoved(gestureRef.current, event.clientY)) draggedRef.current = true;
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = gestureRef.current;
    gestureRef.current = null;
    if (!gesture) return;
    const next = finishDrawerGesture(gesture, event.clientY);
    if (next !== null && next !== gesture.startSnap) {
      draggedRef.current = true;
      applySnap(next);
    }
  };

  const onPointerCancel = () => {
    gestureRef.current = null;
  };

  return (
    <section
      className={`mobile-bottom-drawer is-${snap}`}
      data-testid="mobile-bottom-drawer"
      data-snap={snap}
      aria-label="移动端详情抽屉"
    >
      <div
        className="mobile-drawer-chrome"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      >
        <button
          type="button"
          className="mobile-drawer-handle"
          data-testid="mobile-drawer-handle"
          aria-label={`切换抽屉高度，当前：${DRAWER_SNAP_LABELS[snap]}`}
          onClick={() => {
            if (draggedRef.current) {
              draggedRef.current = false;
              return;
            }
            applySnap(nextSnapOnHandleClick(snap));
          }}
        >
          <span className="mobile-drawer-handle-bar" aria-hidden="true" />
        </button>

        <div className="mobile-drawer-head">
          <div className="mobile-drawer-title-group">
            <strong className="mobile-drawer-title" data-testid="mobile-drawer-title">
              {title}
            </strong>
            {summary && snap === 'collapsed' ? (
              <span className="mobile-drawer-sub">
                {levelLabel(summary.level)}
                {summary.lifespan ? ` · ${summary.lifespan}` : ''}
              </span>
            ) : null}
          </div>

          <div className="mobile-drawer-snap-group" role="group" aria-label="抽屉高度档位">
            {DRAWER_SNAPS.map((tier) => (
              <button
                key={tier}
                type="button"
                className={snap === tier ? 'is-active' : undefined}
                data-testid={`mobile-drawer-snap-${tier}`}
                aria-pressed={snap === tier}
                onClick={() => applySnap(tier)}
              >
                {DRAWER_SNAP_LABELS[tier]}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="mobile-drawer-close"
            data-testid="mobile-drawer-close"
            aria-label="关闭底部抽屉"
            onClick={onCloseAll}
          >
            ✕
          </button>
        </div>
      </div>

      {snap === 'collapsed' ? (
        <div className="mobile-drawer-collapsed-card" data-testid="mobile-drawer-collapsed-card">
          {summary ? (
            <div className="mobile-drawer-collapsed-actions">
              <button
                type="button"
                data-testid="mobile-drawer-open-detail"
                onClick={() => applySnap('half')}
              >
                上滑或点击查看详情
              </button>
              {summary.overlapCount > 1 ? (
                <span className="mobile-drawer-overlap-note">
                  同处重叠 {summary.overlapCount} 项
                </span>
              ) : null}
            </div>
          ) : null}
          {multiSelected.length > 0 ? (
            <div className="mobile-drawer-multiselect" data-testid="mobile-drawer-multiselect">
              <span>多选（{multiSelected.length}）：</span>
              {multiSelected.map((item) => (
                <button
                  key={item.unitId}
                  type="button"
                  onClick={() => {
                    onOpenDetail(item.unitId);
                    setSnap('half');
                  }}
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                data-testid="mobile-multiselect-clear"
                onClick={clearMultiSelect}
              >
                清空多选
              </button>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="mobile-drawer-body" data-testid="mobile-drawer-body">
          {children}
        </div>
      )}
    </section>
  );
}
