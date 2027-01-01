import type { PanelSourceItem } from './panel-sources';

// TR-228 P2-1：变更推导 ID（chg:rename:... / chg:reparent:...）同样不向读者展示
const INTERNAL_ID_RE = /^(?:unit|place|regime|node|pass|piece|era|chg):/;

type Props = { sources: PanelSourceItem[] };

export function SourceList({ sources }: Props) {
  return (
    <ul className="source-list" data-testid="source-list">
      {sources.length === 0 ? (
        <li className="source-list-empty">暂无已解析来源条目</li>
      ) : (
        sources.map((s) => (
          <li key={`${s.id}:${s.locator}`} data-testid={`source-item-${s.id}`}>
            <div className="source-list-title">
              {s.label}
              {s.license ? <span className="source-list-license"> · {s.license}</span> : null}
            </div>
            <div className="source-list-locator">
              {s.kind}
              {/* TR-224：place:/unit: 等内部 ID 不向读者展示 */}
              {INTERNAL_ID_RE.test(s.locator) ? '' : `：${s.locator}`}
            </div>
            {s.note ? <div className="source-list-note">{s.note}</div> : null}
          </li>
        ))
      )}
    </ul>
  );
}

export default SourceList;
