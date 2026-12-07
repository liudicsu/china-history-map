import { useEffect, useMemo, useRef, useState } from 'react';
import { buildSearchEntries, searchUnits, type SearchGroup, type SearchHit } from '@/lib/search';
import type { UnitIndex } from '@/map/unit-index';
import './search.css';

type Props = {
  open: boolean;
  index: UnitIndex | null;
  onClose: () => void;
  onSelect: (hit: SearchHit) => void;
};

export function SearchPalette({ open, index, onClose, onSelect }: Props) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const entries = useMemo(() => (index ? buildSearchEntries(index) : []), [index]);
  const groups: SearchGroup[] = useMemo(
    () => (query.trim() ? searchUnits(entries, query) : []),
    [entries, query],
  );

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="search-palette-backdrop"
      data-testid="search-palette"
      role="dialog"
      aria-label="搜索"
    >
      <div className="search-palette">
        <div className="search-palette-bar">
          <input
            ref={inputRef}
            type="search"
            value={query}
            placeholder="搜索古今地名（如 杭州、应天府、关:剑门）"
            aria-label="搜索"
            data-testid="search-input"
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="button" data-testid="search-close" onClick={onClose}>
            关闭
          </button>
        </div>
        {!index ? (
          <p className="search-empty">政区索引未加载</p>
        ) : query.trim() === '' ? (
          <p className="search-empty">输入地名；繁简与拼音首字母可选。快捷键 / 或 Ctrl/Cmd+K</p>
        ) : groups.length === 0 ? (
          <p className="search-empty" data-testid="search-no-hits">
            无匹配
          </p>
        ) : (
          <ul className="search-groups" data-testid="search-groups">
            {groups.map((g) => (
              <li key={g.placeKey} className="search-group" data-place-key={g.placeKey}>
                <div className="search-group-label">今地：{g.placeLabel}</div>
                <ul>
                  {g.hits.map((hit) => (
                    <li key={hit.unitId}>
                      <button
                        type="button"
                        className="search-hit"
                        data-testid={`search-hit-${hit.unitId}`}
                        data-unit-id={hit.unitId}
                        onClick={() => {
                          onSelect(hit);
                          onClose();
                        }}
                      >
                        <span className="search-hit-name">{hit.name}</span>
                        <span className="search-hit-meta">
                          {hit.level}
                          {hit.vf != null && hit.vt != null ? ` · ${hit.vf}–${hit.vt}` : ''}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
