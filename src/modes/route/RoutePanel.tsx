/**
 * Route form + result + cross-era compare (TASKS 4.6 / DATA §8).
 * Days: always 「暂无可靠程限数据」 while speed-song rules stay empty.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { formatRouteDaysLabel, hasLiveSpeedRules, ROUTE_DAYS_UNAVAILABLE } from '@/routes/speed';
import { loadRouteGraph, resolvePlace } from '@/routes/graph';
import { findRoute, type RouteResult, type Traveler } from '@/routes/pathfind';
import type { RouteGraphBundle } from '@/routes/types';
import './route-panel.css';

const TRAVELERS: { id: Traveler; label: string }[] = [
  { id: 'official', label: '官差' },
  { id: 'courier', label: '急递' },
  { id: 'merchant', label: '商旅' },
  { id: 'grain-barge', label: '漕运' },
  { id: 'army', label: '行军' },
];

export function RoutePanel() {
  const [graph, setGraph] = useState<RouteGraphBundle | null>(null);
  const [from, setFrom] = useState('开封');
  const [to, setTo] = useState('杭州');
  const [year, setYear] = useState(1100);
  const [yearB, setYearB] = useState(1135);
  const [traveler, setTraveler] = useState<Traveler>('grain-barge');
  const [borderRules, setBorderRules] = useState(true);
  const [blocked, setBlocked] = useState('');
  const [result, setResult] = useState<RouteResult | null>(null);
  const [resultB, setResultB] = useState<RouteResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadRouteGraph()
      .then((g) => {
        if (!cancelled) {
          setGraph(g);
          (window as Window & { __chmRouteGraph?: RouteGraphBundle }).__chmRouteGraph = g;
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const daysLabel = useMemo(() => {
    // speed-song rules empty → never show numeric days
    return formatRouteDaysLabel({ rules: [], days: null });
  }, []);

  const run = useCallback(() => {
    if (!graph) return;
    setError(null);
    const q = {
      from: resolvePlace(from),
      to: resolvePlace(to),
      year,
      traveler,
      borderRules,
      blockedNodes: blocked
        .split(/[,，\s]+/)
        .map((s) => resolvePlace(s))
        .filter(Boolean),
      algorithm: 'astar' as const,
    };
    const a = findRoute(graph, q);
    setResult(a);
    const b = findRoute(graph, { ...q, year: yearB });
    setResultB(b);
    (window as Window & { __chmLastRoute?: RouteResult }).__chmLastRoute = a;
  }, [graph, from, to, year, yearB, traveler, borderRules, blocked]);

  return (
    <aside className="route-panel" data-testid="route-panel">
      <header className="route-panel__head">
        <h2>路线</h2>
        <p className="route-panel__hint">北宋 / 南宋·金 路网示意（DATA §8）</p>
      </header>

      <form
        className="route-panel__form"
        data-testid="route-form"
        onSubmit={(e) => {
          e.preventDefault();
          run();
        }}
      >
        <label>
          起点
          <input data-testid="route-from" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          终点
          <input data-testid="route-to" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <label>
          年份
          <input
            data-testid="route-year"
            type="number"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          />
        </label>
        <label>
          比较年
          <input
            data-testid="route-year-b"
            type="number"
            value={yearB}
            onChange={(e) => setYearB(Number(e.target.value))}
          />
        </label>
        <label>
          行旅
          <select
            data-testid="route-traveler"
            value={traveler}
            onChange={(e) => setTraveler(e.target.value as Traveler)}
          >
            {TRAVELERS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label className="route-panel__check">
          <input
            data-testid="route-border-rules"
            type="checkbox"
            checked={borderRules}
            onChange={(e) => setBorderRules(e.target.checked)}
          />
          过境规则
        </label>
        <label>
          封锁节点
          <input
            data-testid="route-blocked"
            placeholder="node:jianmen"
            value={blocked}
            onChange={(e) => setBlocked(e.target.value)}
          />
        </label>
        <button type="submit" data-testid="route-submit" disabled={!graph}>
          寻路
        </button>
      </form>

      {error && (
        <p className="route-panel__error" data-testid="route-error">
          {error}
        </p>
      )}

      <section className="route-panel__result" data-testid="route-result">
        <h3>结果（{year}）</h3>
        {result ? (
          result.ok ? (
            <>
              <p data-testid="route-length">里程约 {Math.round(result.lengthKm)} km</p>
              <p data-testid="route-days">{daysLabel}</p>
              <p data-testid="route-confidence">置信：{result.confidence}</p>
              <ol data-testid="route-nodes">
                {result.nodes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ol>
              {result.crossings.length > 0 && (
                <p data-testid="route-crossings">
                  过境：
                  {result.crossings.map((c) => `${c.nodeId}（${c.ruleId}）`).join('；')}
                </p>
              )}
              {!hasLiveSpeedRules([]) && (
                <p className="route-panel__days-note">{ROUTE_DAYS_UNAVAILABLE}</p>
              )}
            </>
          ) : (
            <p data-testid="route-empty">{result.message ?? '无路径'}</p>
          )
        ) : (
          <p>尚未寻路</p>
        )}
      </section>

      <section className="route-panel__compare" data-testid="route-compare">
        <h3>跨时代比较（{yearB}）</h3>
        {resultB?.ok ? (
          <>
            <p data-testid="route-length-b">里程约 {Math.round(resultB.lengthKm)} km</p>
            <p data-testid="route-days-b">{daysLabel}</p>
            <p data-testid="route-edges-b">{resultB.edgeIds.join(', ')}</p>
          </>
        ) : (
          <p data-testid="route-compare-empty">{resultB?.message ?? '—'}</p>
        )}
      </section>
    </aside>
  );
}
