import { useEffect, useMemo, useRef, useState } from 'react';
import type { UnitIndex } from '@/map/unit-index';
import { useMapCommands } from '@/store/map-commands';
import { DiffClient } from '@/workers/diff';
import { diffItemsToCsv } from './diff';
import { kaifengFuBbox } from './kaifeng-bbox';
import { useCompareSession } from './store';
import type { DiffListItem, DiffListKind, DiffResult } from './types';

const KIND_LABEL: Record<DiffListKind, string> = {
  rename: '改名',
  reparent: '改隶',
  unchanged: '不变',
};

type Props = {
  /** Unit index for worker init (diff runs in diff.worker, not on the UI thread). */
  index: UnitIndex | null;
  /** Optional demo/accept only — default false = full lineage diff at level. */
  useKaifengBbox?: boolean;
  /** Test hook: inject a client (e.g. MessageChannel stand-in). Default fromViteWorker. */
  clientFactory?: () => DiffClient;
};

export function DiffPanel({ index, useKaifengBbox = false, clientFactory }: Props) {
  const yearA = useCompareSession((s) => s.yearA);
  const yearB = useCompareSession((s) => s.yearB);
  const level = useCompareSession((s) => s.level);
  const selectedId = useCompareSession((s) => s.selectedId);
  const selectedItem = useCompareSession((s) => s.selectedItem);
  const kindFilter = useCompareSession((s) => s.kindFilter);
  const selectItem = useCompareSession((s) => s.selectItem);
  const setKindFilter = useCompareSession((s) => s.setKindFilter);
  const go = useMapCommands((s) => s.go);
  const [onlyChanges, setOnlyChanges] = useState(true);
  const [result, setResult] = useState<DiffResult | null>(null);
  const [workerReady, setWorkerReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clientRef = useRef<DiffClient | null>(null);

  useEffect(() => {
    if (!index) return;
    const client = clientFactory ? clientFactory() : DiffClient.fromViteWorker();
    clientRef.current = client;
    let cancelled = false;
    void client
      .init(index)
      .then(() => {
        if (!cancelled) setWorkerReady(true);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
      setWorkerReady(false);
      clientRef.current = null;
      client.dispose();
    };
  }, [index, clientFactory]);

  useEffect(() => {
    if (!workerReady || !clientRef.current) return;
    let cancelled = false;
    const bbox = useKaifengBbox ? kaifengFuBbox() : null;
    void clientRef.current
      .diff({ yearA, yearB, level, bbox })
      .then((next) => {
        if (!cancelled) {
          setResult(next);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
    };
  }, [workerReady, yearA, yearB, level, useKaifengBbox]);

  const visible = useMemo(() => {
    if (!result) return [] as DiffListItem[];
    let rows = result.items;
    if (onlyChanges) rows = rows.filter((r) => r.kind !== 'unchanged');
    if (kindFilter && kindFilter.size > 0) {
      rows = rows.filter((r) => kindFilter.has(r.kind));
    }
    return rows;
  }, [result, onlyChanges, kindFilter]);

  useEffect(() => {
    if (selectedId && !visible.some((v) => v.id === selectedId)) {
      selectItem(null);
    }
  }, [visible, selectedId, selectItem]);

  const onPick = (item: DiffListItem) => {
    selectItem(item);
    if (item.seat) {
      const center: [number, number] = [item.seat.lng, item.seat.lat];
      go({
        year: yearB,
        camera: { center, zoom: 9 },
        focusUnit: {
          unitId: item.toIds[0] ?? item.fromIds[0]!,
          flyTo: { center, zoom: 9 },
        },
      });
    }
  };

  const exportCsv = () => {
    if (!result) return;
    const csv = diffItemsToCsv(visible.length ? visible : result.items);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `compare-diff-${yearA}-${yearB}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const toggleKind = (kind: DiffListKind) => {
    const next = new Set(kindFilter ?? []);
    if (next.has(kind)) next.delete(kind);
    else next.add(kind);
    setKindFilter(next.size ? next : null);
  };

  return (
    <aside
      className="compare-diff-panel"
      data-testid="compare-diff-panel"
      data-diff-source={workerReady ? 'worker' : 'pending'}
      aria-label="政区差异清单"
    >
      <div className="compare-diff-toolbar">
        <span data-testid="compare-diff-count">
          变动 {result ? result.counts.rename + result.counts.reparent : 0} · 清单{' '}
          <strong data-testid="compare-diff-list-count">{visible.length}</strong>
        </span>
        <label>
          <input
            type="checkbox"
            checked={onlyChanges}
            onChange={(e) => setOnlyChanges(e.target.checked)}
          />{' '}
          隐藏不变
        </label>
        {(['rename', 'reparent', 'unchanged'] as DiffListKind[]).map((k) => (
          <button
            key={k}
            type="button"
            data-testid={`compare-diff-filter-${k}`}
            aria-pressed={kindFilter?.has(k) ?? false}
            onClick={() => toggleKind(k)}
          >
            {KIND_LABEL[k]} {result?.counts[k] ?? 0}
          </button>
        ))}
        <button type="button" data-testid="compare-diff-export" onClick={exportCsv}>
          导出 CSV
        </button>
      </div>
      <p className="compare-diff-missing" data-testid="compare-diff-missing-kinds">
        诚实缺失（无 UnitChange 产品）：新设/析置、省并/撤销未列出
      </p>
      {error ? (
        <p role="alert" data-testid="compare-diff-error">
          {error}
        </p>
      ) : null}
      <ul className="compare-diff-list" data-testid="compare-diff-list">
        {visible.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              data-testid={`compare-diff-item-${item.id}`}
              className={`compare-diff-kind-${item.kind}`}
              data-seat-lng={item.seat?.lng ?? ''}
              data-seat-lat={item.seat?.lat ?? ''}
              aria-current={selectedId === item.id ? 'true' : undefined}
              onClick={() => onPick(item)}
            >
              <span>{KIND_LABEL[item.kind]}</span> {item.label}
              {item.year != null ? ` · ${item.year}` : ''}
            </button>
          </li>
        ))}
      </ul>
      {selectedItem ? (
        <div className="compare-diff-card" data-testid="compare-diff-card">
          <strong>{selectedItem.label}</strong>
          <div>
            A {yearA}：{selectedItem.fromName}
          </div>
          <div>
            B {yearB}：{selectedItem.toName}
          </div>
          {selectedItem.year != null ? <div>变动：{selectedItem.year}</div> : null}
          <div>治所：{selectedItem.seat ? '有坐标' : '未知'} · 边界：提示未算（无面差）</div>
        </div>
      ) : null}
    </aside>
  );
}
