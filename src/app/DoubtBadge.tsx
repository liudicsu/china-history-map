import { getDoubtDisplayText, type ReviewDoubtItem } from '@/data/review-doubt';

export interface DoubtBadgeProps {
  item: ReviewDoubtItem;
  compact?: boolean;
}

/**
 * TR-198 (P1-3)：对 review/*.json 中 status === 'doubt' 的条目展示醒目但克制的
 * 「待复核 / 存疑」标识与客观缺口说明，避免与 535 条 pass 混同。
 */
export function DoubtBadge({ item, compact = false }: DoubtBadgeProps) {
  return (
    <div
      className={compact ? 'review-doubt-notice is-compact' : 'review-doubt-notice'}
      role="note"
      data-testid="review-doubt-badge"
      data-review-status="doubt"
      data-entity-id={item.entityId}
    >
      <span className="review-doubt-pill">待复核 / 存疑</span>
      <span className="review-doubt-text">{getDoubtDisplayText(item)}</span>
    </div>
  );
}
