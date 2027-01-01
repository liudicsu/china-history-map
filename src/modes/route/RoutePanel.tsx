/**
 * Route form + result + cross-era compare (TASKS 4.6 / DATA §8 / M6 6.2).
 * Days: always 「暂无可靠程限数据」 while speed-song rules stay empty.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { formatRouteDaysLabel, hasLiveSpeedRules, ROUTE_DAYS_UNAVAILABLE } from '@/routes/speed';
import { formatPlaceLabel, loadRouteGraph, resolvePlace } from '@/routes/graph';
import { confidenceLabel } from '@/lib/level-label';
import { findRoute, type RouteResult, type Traveler } from '@/routes/pathfind';
import type { RouteGraphBundle } from '@/routes/types';
import { parseYearParam, withRouteParams } from '@/map/url';
import { parseRouteParams } from '@/map/url-deferred';
import { YearNumberInput, clampYearInput } from '@/timeline/YearNumberInput';
import { TryExamples } from '@/onboarding/TryExamples';
import type { TryExample } from '@/onboarding/examples';
import { useTableViews } from '@/store/table-views';
import './route-panel.css';

/** TR-224：路线结果中的内部 node/edge/rule id 与英文提示改为面向读者的中文。 */
const ROUTE_MESSAGE_LABELS: Readonly<Record<string, string>> = {
  'unknown node': '未找到起点或终点地名，请换用历史地名或今地名重试。',
  'endpoint blocked': '起点或终点已被封锁，无法寻路。',
  'no path': '当前条件下没有可通行的路线。',
};

function routeMessageLabel(message: string | undefined, fallback: string): string {
  if (!message) return fallback;
  const known = ROUTE_MESSAGE_LABELS[message];
  if (known) return known;
  if (/^[\x20-\x7e]+$/.test(message)) return '路线数据暂时无法加载，请稍后重试。';
  return message;
}

const BORDER_RULE_LABELS: Readonly<Record<string, string>> = {
  'border:song-jin-1142-1234': '宋金边界',
};

const TRAVELERS: { id: Traveler; label: string }[] = [
  { id: 'official', label: '官差' },
  { id: 'courier', label: '急递' },
  { id: 'merchant', label: '商旅' },
  { id: 'grain-barge', label: '漕运' },
  { id: 'army', label: '行军' },
];

/**
 * 将当前路线参数同步写回浏览器地址栏（TR-223 P2-3），采用 replaceState 避免污染历史栈或循环更新。
 */
export function syncRouteParamsToUrl(params: {
  from: string;
  to: string;
  year: number;
  yearB: number;
  traveler: Traveler;
}): void {
  if (typeof window === 'undefined' || !window.location || !window.history?.replaceState) return;
  const rf = params.from.trim();
  const rt = params.to.trim();
  if (!rf || !rt) return;
  const nextSearch = withRouteParams(window.location.search, {
    rf,
    rt,
    rmode: params.traveler,
    ry: [params.year, params.yearB],
  });
  if (nextSearch === window.location.search) return;
  const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
  window.history.replaceState(null, '', nextUrl);
}

function readInitialRouteForm() {
  const search = typeof window !== 'undefined' ? window.location.search : '';
  const rp = parseRouteParams(search);
  const hasDeepLink = Boolean(rp.rf && rp.rt);
  const from = rp.rf ? formatPlaceLabel(rp.rf) : '开封';
  const to = rp.rt ? formatPlaceLabel(rp.rt) : '杭州';
  const year = clampYearInput(rp.ry[0] ?? (hasDeepLink ? parseYearParam(search) : 1100), 1100);
  const yearB = clampYearInput(rp.ry[1] ?? (year === 1100 ? 1135 : 1142), 1135);
  const traveler = (rp.rmode as Traveler | null) ?? (hasDeepLink ? 'official' : 'grain-barge');
  return { hasDeepLink, from, to, year, yearB, traveler };
}

export interface RoutePanelProps {
  urlEpoch?: number;
  onSelectExample?: (example: TryExample) => void;
}

export function RoutePanel({ urlEpoch = 0, onSelectExample }: RoutePanelProps) {
  const [initial] = useState(readInitialRouteForm);
  const [graph, setGraph] = useState<RouteGraphBundle | null>(null);
  const nodeLabel = (id: string): string => {
    const named = graph?.nodes.find((n) => n.id === id)?.name;
    if (named) return named;
    const label = formatPlaceLabel(id);
    return label.startsWith('node:') ? '未命名地点' : label;
  };
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [year, setYearState] = useState(initial.year);
  const [yearB, setYearBState] = useState(initial.yearB);
  const [urlDirty, setUrlDirty] = useState(false);
  // 兜底夹紧到 [907, 1368]，防止任何来源写入越界年份（TR-218 P2-1）。
  const setYear = useCallback((next: number) => {
    setUrlDirty(true);
    setYearState((prev) => clampYearInput(next, prev));
  }, []);
  const setYearB = useCallback((next: number) => {
    setUrlDirty(true);
    setYearBState((prev) => clampYearInput(next, prev));
  }, []);
  const [traveler, setTraveler] = useState<Traveler>(initial.traveler);
  const [borderRules, setBorderRules] = useState(true);
  const [blocked, setBlocked] = useState('');
  const [result, setResult] = useState<RouteResult | null>(null);
  const [resultB, setResultB] = useState<RouteResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  // TR-228 P2-4：路网加载失败时提供「重试加载」入口；graphReloadKey 递增即重新触发加载。
  const [graphLoadFailed, setGraphLoadFailed] = useState(false);
  const [graphReloadKey, setGraphReloadKey] = useState(0);
  useEffect(() => {
    if (!urlDirty) return;
    syncRouteParamsToUrl({ from, to, year, yearB, traveler });
  }, [urlDirty, from, to, year, yearB, traveler]);

  const runWithParams = useCallback(
    (
      activeGraph: RouteGraphBundle,
      params: {
        from: string;
        to: string;
        year: number;
        yearB: number;
        traveler: Traveler;
        borderRules: boolean;
        blocked: string;
      },
    ) => {
      setError(null);
      const q = {
        from: resolvePlace(params.from),
        to: resolvePlace(params.to),
        year: params.year,
        traveler: params.traveler,
        borderRules: params.borderRules,
        blockedNodes: params.blocked
          .split(/[,，、\s]+/)
          .map((s) => resolvePlace(s))
          .filter(Boolean),
        algorithm: 'astar' as const,
      };
      syncRouteParamsToUrl({
        from: params.from,
        to: params.to,
        year: params.year,
        yearB: params.yearB,
        traveler: params.traveler,
      });
      const a = findRoute(activeGraph, q);
      setResult(a);
      const b = findRoute(activeGraph, { ...q, year: params.yearB });
      setResultB(b);
      (window as Window & { __chmLastRoute?: RouteResult }).__chmLastRoute = a;
      const nodeNames: Record<string, string> = {};
      for (const node of activeGraph.nodes) {
        if (node.name) nodeNames[node.id] = node.name;
      }
      const travelerLabel =
        TRAVELERS.find((t) => t.id === params.traveler)?.label ?? params.traveler;
      useTableViews.getState().setRouteSnapshot({
        fromLabel: params.from,
        toLabel: params.to,
        year: params.year,
        travelerLabel,
        result: a,
        nodeNames,
        hasLiveSpeedRules: false,
      });
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    void loadRouteGraph()
      .then((g) => {
        if (cancelled) return;
        setGraph(g);
        setGraphLoadFailed(false);
        (window as Window & { __chmRouteGraph?: RouteGraphBundle }).__chmRouteGraph = g;
        // Auto-run when opened via deep link carrying rf & rt (DESIGN §3.9 / M6 6.2).
        const current = readInitialRouteForm();
        if (current.hasDeepLink) {
          setFrom(current.from);
          setTo(current.to);
          setYear(current.year);
          setYearB(current.yearB);
          setTraveler(current.traveler);
          runWithParams(g, {
            from: current.from,
            to: current.to,
            year: current.year,
            yearB: current.yearB,
            traveler: current.traveler,
            borderRules: true,
            blocked: '',
          });
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setGraphLoadFailed(true);
          setError(
            routeMessageLabel(
              e instanceof Error ? e.message : String(e),
              '路线数据暂时无法加载，请稍后重试。',
            ),
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [runWithParams, urlEpoch, setYear, setYearB, graphReloadKey]);

  const daysLabel = useMemo(() => {
    // speed-song rules empty → never show numeric days
    return formatRouteDaysLabel({ rules: [], days: null });
  }, []);

  const run = useCallback(() => {
    if (!graph) return;
    runWithParams(graph, { from, to, year, yearB, traveler, borderRules, blocked });
  }, [graph, from, to, year, yearB, traveler, borderRules, blocked, runWithParams]);

  const handleTryExample = (example: TryExample) => {
    if (onSelectExample) {
      onSelectExample(example);
    }
    if (!example.route) return;
    const nextFrom = formatPlaceLabel(example.route.from);
    const nextTo = formatPlaceLabel(example.route.to);
    setFrom(nextFrom);
    setTo(nextTo);
    setYear(example.route.year);
    setYearB(example.route.yearB);
    setTraveler(example.route.traveler);
    setBlocked('');
    if (graph) {
      runWithParams(graph, {
        from: nextFrom,
        to: nextTo,
        year: example.route.year,
        yearB: example.route.yearB,
        traveler: example.route.traveler,
        borderRules: true,
        blocked: '',
      });
    }
  };

  return (
    <aside className="route-panel" data-testid="route-panel" aria-label="路线规划" tabIndex={0}>
      <header className="route-panel__head">
        <h2>路线</h2>
        <p className="route-panel__hint">北宋 / 南宋·金 路网示意（依据历史文献整理）</p>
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
          <input
            data-testid="route-from"
            value={from}
            onChange={(e) => {
              setUrlDirty(true);
              setFrom(e.target.value);
            }}
          />
        </label>
        <label>
          终点
          <input
            data-testid="route-to"
            value={to}
            onChange={(e) => {
              setUrlDirty(true);
              setTo(e.target.value);
            }}
          />
        </label>
        <label>
          年份
          <YearNumberInput data-testid="route-year" year={year} onCommit={setYear} />
        </label>
        <label>
          比较年
          <YearNumberInput data-testid="route-year-b" year={yearB} onCommit={setYearB} />
        </label>
        <label>
          行旅
          <select
            data-testid="route-traveler"
            value={traveler}
            onChange={(e) => {
              setUrlDirty(true);
              setTraveler(e.target.value as Traveler);
            }}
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
            placeholder="例如：剑门关、泗州"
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
          {graphLoadFailed && !graph ? (
            <button
              type="button"
              className="route-panel__retry"
              data-testid="route-retry"
              onClick={() => {
                setError(null);
                setGraphLoadFailed(false);
                setGraphReloadKey((k) => k + 1);
              }}
            >
              重试加载
            </button>
          ) : null}
        </p>
      )}

      <section className="route-panel__result" data-testid="route-result">
        <h3>结果（{year}）</h3>
        {result ? (
          result.ok ? (
            <>
              <p data-testid="route-length">里程约 {Math.round(result.lengthKm)} km</p>
              <p data-testid="route-days">{daysLabel}</p>
              <p data-testid="route-confidence">置信：{confidenceLabel(result.confidence)}</p>
              <ol data-testid="route-nodes">
                {result.nodes.map((n) => (
                  <li key={n} data-node-id={n}>
                    {nodeLabel(n)}
                  </li>
                ))}
              </ol>
              {result.crossings.length > 0 && (
                <p data-testid="route-crossings">
                  过境：
                  {result.crossings
                    .map(
                      (c) =>
                        `${nodeLabel(c.nodeId)}（${BORDER_RULE_LABELS[c.ruleId] ?? '过境规则'}）`,
                    )
                    .join('；')}
                </p>
              )}
              {!hasLiveSpeedRules([]) && (
                <p className="route-panel__days-note">{ROUTE_DAYS_UNAVAILABLE}</p>
              )}
            </>
          ) : (
            <p data-testid="route-empty">{routeMessageLabel(result.message, '无路径')}</p>
          )
        ) : (
          <>
            <p>尚未寻路</p>
            <TryExamples
              mode="route"
              onSelectExample={handleTryExample}
              heading="试试看 · 经典路线"
            />
          </>
        )}
      </section>

      <section className="route-panel__compare" data-testid="route-compare">
        <h3>跨时代比较（{yearB}）</h3>
        {resultB?.ok ? (
          <>
            <p data-testid="route-length-b">里程约 {Math.round(resultB.lengthKm)} km</p>
            <p data-testid="route-days-b">{daysLabel}</p>
            <p data-testid="route-edges-b">{resultB.nodes.map((n) => nodeLabel(n)).join(' → ')}</p>
          </>
        ) : (
          <p data-testid="route-compare-empty">{routeMessageLabel(resultB?.message, '—')}</p>
        )}
      </section>
    </aside>
  );
}
