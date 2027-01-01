import { useEffect, useMemo, useRef, useState } from 'react';
import { useDialogFocus } from '@/a11y/useDialogFocus';
import {
  buildSearchEntries,
  searchUnits,
  type PinyinExtractor,
  type SearchGroup,
  type SearchHit,
} from '@/lib/search';
import type { UnitIndex } from '@/map/unit-index';
import { levelLabel } from '@/lib/level-label';
import './search.css';

export type PinyinInitialsFn = (text: string) => string;
export type PinyinKeysFn = (text: string) => {
  initials: string;
  full: string;
  syllables?: readonly string[];
};
type PinyinLoader = () => Promise<{
  pinyinInitials: PinyinInitialsFn;
  pinyinKeys?: PinyinKeysFn;
}>;

const defaultPinyinLoader: PinyinLoader = () => import('@/lib/search/pinyin');
let pinyinLoader: PinyinLoader = defaultPinyinLoader;
let cachedInitialsFn: PinyinExtractor | null = null;
let inFlightInitials: Promise<PinyinExtractor | null> | null = null;

function loadPinyinInitials(): Promise<PinyinExtractor | null> {
  if (cachedInitialsFn) return Promise.resolve(cachedInitialsFn);
  if (inFlightInitials) return inFlightInitials;
  const promise = pinyinLoader()
    .then((mod) => {
      const fn: PinyinExtractor = mod.pinyinKeys ?? mod.pinyinInitials;
      cachedInitialsFn = fn;
      return fn;
    })
    .catch(() => null)
    .finally(() => {
      inFlightInitials = null;
    });
  inFlightInitials = promise;
  return promise;
}

/** Test helper: override or reset the lazy pinyin loader and cached module state. */
export function setPinyinLoaderForTest(loader: PinyinLoader | null): void {
  pinyinLoader = loader ?? defaultPinyinLoader;
  cachedInitialsFn = null;
  inFlightInitials = null;
}

type Props = {
  open: boolean;
  index: UnitIndex | null;
  year?: number;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onClose: () => void;
  onSelect: (hit: SearchHit) => void;
};

export function isImeComposingKeyEvent(event: {
  nativeEvent?: { isComposing?: boolean };
  isComposing?: boolean;
  keyCode?: number;
}): boolean {
  return Boolean(event.nativeEvent?.isComposing || event.isComposing || event.keyCode === 229);
}

export function SearchPalette({
  open,
  index,
  year,
  loading = false,
  error = null,
  onRetry,
  onClose,
  onSelect,
}: Props) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [initialsFn, setInitialsFn] = useState<PinyinExtractor | null>(() => cachedInitialsFn);
  useEffect(() => {
    if (!open || initialsFn) return;
    let cancelled = false;
    void loadPinyinInitials().then((fn) => {
      if (!cancelled && fn) setInitialsFn(() => fn);
    });
    return () => {
      cancelled = true;
    };
  }, [open, initialsFn]);
  const entries = useMemo(
    () => (index ? buildSearchEntries(index, initialsFn ?? undefined) : []),
    [index, initialsFn],
  );
  const groups: SearchGroup[] = useMemo(
    () => (query.trim() ? searchUnits(entries, query, year != null ? { year } : undefined) : []),
    [entries, query, year],
  );
  const flatHits: SearchHit[] = useMemo(() => groups.flatMap((g) => g.hits), [groups]);

  const { suppressRestoreFocus } = useDialogFocus({
    open,
    containerRef: dialogRef,
    initialFocusRef: inputRef,
    onEscape: onClose,
  });

  const normalizedActiveIndex =
    flatHits.length === 0 ? -1 : Math.min(Math.max(activeIndex, 0), flatHits.length - 1);

  const selectHit = (hit: SearchHit) => {
    // 选中结果后焦点将进入目标面板/地图，关闭时不再把焦点抢回触发按钮。
    suppressRestoreFocus();
    onSelect(hit);
    onClose();
  };

  if (!open) return null;

  let hitCursor = 0;

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="search-palette-backdrop"
      data-testid="search-palette"
      role="dialog"
      aria-modal="true"
      aria-label="搜索"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={(event) => {
        if (isImeComposingKeyEvent(event)) return;
        if (flatHits.length === 0) return;
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          setActiveIndex((prev) => (prev + 1) % flatHits.length);
        } else if (event.key === 'ArrowUp') {
          event.preventDefault();
          setActiveIndex((prev) => (prev - 1 + flatHits.length) % flatHits.length);
        } else if (event.key === 'Enter' && event.target === inputRef.current) {
          const hit = flatHits[normalizedActiveIndex];
          if (hit) {
            event.preventDefault();
            selectHit(hit);
          }
        }
      }}
    >
      <div className="search-palette">
        <div className="search-palette-bar">
          <input
            ref={inputRef}
            type="search"
            value={query}
            placeholder="搜索古今地名（如 杭州、应天府、关:剑门）"
            aria-label="搜索"
            aria-activedescendant={
              normalizedActiveIndex >= 0
                ? `search-hit-opt-${flatHits[normalizedActiveIndex]!.unitId}`
                : undefined
            }
            data-testid="search-input"
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
          />
          <button type="button" data-testid="search-close" onClick={onClose}>
            关闭
          </button>
        </div>
        {!index ? (
          loading ? (
            <p className="search-empty" data-testid="search-loading">
              正在加载政区索引…
            </p>
          ) : error ? (
            <div className="search-error" role="alert" data-testid="search-error">
              <span>{error}</span>
              {onRetry ? (
                <button
                  type="button"
                  className="search-retry-btn"
                  data-testid="search-retry"
                  onClick={onRetry}
                >
                  重试
                </button>
              ) : null}
            </div>
          ) : (
            <div className="search-error" data-testid="search-unloaded">
              <span>政区索引未加载</span>
              {onRetry ? (
                <button
                  type="button"
                  className="search-retry-btn"
                  data-testid="search-retry"
                  onClick={onRetry}
                >
                  重试
                </button>
              ) : null}
            </div>
          )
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
                  {g.hits.map((hit) => {
                    const idx = hitCursor++;
                    const isActive = idx === normalizedActiveIndex;
                    return (
                      <li key={hit.unitId}>
                        <button
                          id={`search-hit-opt-${hit.unitId}`}
                          type="button"
                          className={`search-hit${isActive ? ' is-active' : ''}`}
                          data-testid={`search-hit-${hit.unitId}`}
                          data-unit-id={hit.unitId}
                          data-active={isActive ? 'true' : 'false'}
                          aria-current={isActive ? 'true' : undefined}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => selectHit(hit)}
                        >
                          <span className="search-hit-name">{hit.name}</span>
                          <span className="search-hit-meta" data-level={hit.level}>
                            {levelLabel(hit.level)}
                            {hit.vf != null && hit.vt != null ? ` · ${hit.vf}–${hit.vt}` : ''}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
