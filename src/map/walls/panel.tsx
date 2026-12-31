import { DoubtBadge } from '@/app/DoubtBadge';
import { findDoubtForEntity, useReviewDoubt, type ReviewDoubtItem } from '@/data/review-doubt';
import { remainsLabel, type WallNarrative } from './load';

const UNKNOWN = '未知';

export function WallJinPanel({
  wall,
  onClose,
  doubtMap,
}: {
  wall: WallNarrative;
  onClose: () => void;
  doubtMap?: ReadonlyMap<string, ReviewDoubtItem>;
}) {
  const resolvedDoubtMap = useReviewDoubt(doubtMap);
  const doubtItem = findDoubtForEntity(resolvedDoubtMap, wall.id);
  const context = wall.context && wall.context.length > 0 ? wall.context.join('、') : UNKNOWN;
  const remains = remainsLabel(wall.remains);
  const builder = wall.builder?.trim() ? wall.builder : UNKNOWN;
  const builtFrom =
    wall.builtFrom != null && Number.isFinite(wall.builtFrom) ? String(wall.builtFrom) : UNKNOWN;

  return (
    <aside
      className="wall-jin-panel"
      data-testid="wall-jin-panel"
      data-wall={wall.id}
      aria-label="金界壕段"
    >
      <header className="wall-jin-panel-head">
        <h2 data-testid="wall-jin-panel-title">{wall.name}</h2>
        <button
          type="button"
          data-testid="wall-jin-panel-close"
          aria-label="关闭"
          onClick={onClose}
        >
          ✕
        </button>
      </header>
      {doubtItem ? <DoubtBadge item={doubtItem} compact /> : null}
      <dl className="wall-jin-panel-fields">
        <div>
          <dt>建造者</dt>
          <dd data-testid="wall-field-builder">{builder}</dd>
        </div>
        <div>
          <dt>始建</dt>
          <dd data-testid="wall-field-builtFrom">{builtFrom}</dd>
        </div>
        <div>
          <dt>对峙语境</dt>
          <dd data-testid="wall-field-context">{context}</dd>
        </div>
        <div>
          <dt>遗存</dt>
          <dd data-testid="wall-field-remains">{remains}</dd>
        </div>
      </dl>
    </aside>
  );
}
