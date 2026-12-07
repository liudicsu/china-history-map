import type { PanelSourceItem } from './panel-sources';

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
              {s.kind}: {s.locator}
            </div>
            {s.note ? <div className="source-list-note">{s.note}</div> : null}
          </li>
        ))
      )}
    </ul>
  );
}

export default SourceList;
