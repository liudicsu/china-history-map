import { useMemo, useState } from 'react';
import { labelMatchesHover } from '@/charts/hover-broadcast';
import {
  CURRENCY_UNIT_LABELS,
  evaluatePrice,
  formatIntervalRmb,
  formatIntervalUsd,
} from '@/lib/price';
import { useChartDock } from '@/store/chart-dock';
import { usePriceCard } from '@/store/price-card';
import { AiBadge } from '@/app/AiBadge';
import { DoubtBadge } from '@/app/DoubtBadge';
import { findDoubtForEntity, useReviewDoubt, type ReviewDoubtItem } from '@/data/review-doubt';
import type { LookupStore } from '@/workers/lookup-types';
import { lookupEntity } from '@/workers/lookup-query';
import { levelLabel } from '@/lib/level-label';
import { ChangeEventList } from './ChangeEventList';
import { ClaimsChip } from './ClaimsChip';
import { HomonymPanel } from './HomonymPanel';
import { NameLineageSwimlane } from './NameLineageSwimlane';
import { NowCard } from './NowCard';
import { ParentStairs } from './ParentStairs';
import { ShapeFilmstrip } from './ShapeFilmstrip';
import { SourceList } from './SourceList';
import { claimsFromEntity, sourcesFromEntity } from './panel-sources';
import './panel.css';

export type EntityPanelTab =
  'overview' | 'lineage' | 'affiliation' | 'geo' | 'econ' | 'military' | 'events' | 'sources';

const TABS: { id: EntityPanelTab; label: string }[] = [
  { id: 'overview', label: '概览' },
  { id: 'lineage', label: '沿革' },
  { id: 'affiliation', label: '隶属' },
  { id: 'geo', label: '地理' },
  { id: 'econ', label: '经济' },
  { id: 'military', label: '军事' },
  { id: 'events', label: '事件' },
  { id: 'sources', label: '来源' },
];

type Props = {
  entityId: string;
  year: number;
  store: LookupStore;
  onClose: () => void;
  onYearChange?: (year: number) => void;
  onOpenEntity?: (id: string) => void;
  doubtMap?: ReadonlyMap<string, ReviewDoubtItem>;
};

function nameAtYear(
  lineage: ReturnType<typeof lookupEntity>['lineage'],
  year: number,
  fallback: string,
): string {
  const hit = lineage.find((s) => s.vf != null && s.vt != null && s.vf <= year && year < s.vt);
  return hit?.name ?? fallback;
}

export function EntityPanel({
  entityId,
  year,
  store,
  onClose,
  onYearChange,
  onOpenEntity,
  doubtMap,
}: Props) {
  const resolvedDoubtMap = useReviewDoubt(doubtMap);
  const doubtItem = findDoubtForEntity(resolvedDoubtMap, entityId);
  const [tab, setTab] = useState<EntityPanelTab>('overview');
  const result = useMemo(
    () => lookupEntity(store, { id: entityId, t: year }),
    [store, entityId, year],
  );
  const sources = useMemo(() => sourcesFromEntity(result), [result]);
  const claims = useMemo(() => claimsFromEntity(result), [result]);
  const titleName = result.entry?.name ?? '未命名地名';
  const chartHoverId = useChartDock((s) => s.hoverEntityId);
  const openPriceCard = usePriceCard((s) => s.openCard);
  const econPriceEval = useMemo(
    () => evaluatePrice({ year, quantity: 1, purpose: 'goods' }),
    [year],
  );
  const currentName = nameAtYear(result.lineage, year, titleName);

  const tabEnabled: Record<EntityPanelTab, boolean> = {
    overview: result.found,
    lineage: result.found && (result.lineage.length > 0 || result.changes.length > 0),
    affiliation:
      result.found &&
      (result.parentLinks.length > 0 ||
        result.homonyms.length > 0 ||
        result.samePlaceDifferentNames.length > 0),
    geo: false,
    econ: result.found,
    military: false,
    events: result.found && result.changes.length > 0,
    sources: result.found && sources.length > 0,
  };

  const activeTab = tabEnabled[tab] ? tab : (TABS.find((t) => tabEnabled[t.id])?.id ?? 'overview');

  if (!result.found) {
    return (
      <aside className="entity-panel" data-testid="entity-panel" data-entity={entityId}>
        <header className="entity-panel-head">
          <h2>未找到实体</h2>
          <AiBadge />
          <button
            type="button"
            className="entity-panel-close"
            data-testid="entity-panel-close"
            onClick={onClose}
          >
            ✕
          </button>
        </header>
        <p className="panel-empty">未找到对应的历史地名，请通过搜索重新选择。</p>
      </aside>
    );
  }

  return (
    <aside
      className={
        labelMatchesHover(titleName, chartHoverId) || labelMatchesHover(currentName, chartHoverId)
          ? 'entity-panel is-chart-hover'
          : 'entity-panel'
      }
      data-testid="entity-panel"
      data-entity={entityId}
      data-chart-hover={
        labelMatchesHover(titleName, chartHoverId) || labelMatchesHover(currentName, chartHoverId)
          ? '1'
          : '0'
      }
    >
      <header className="entity-panel-head">
        <div className="entity-panel-titles">
          <h2 data-testid="entity-panel-title">{titleName}</h2>
          <div className="entity-panel-sub" data-level={result.entry?.level ?? ''}>
            {[
              levelLabel(result.entry?.level),
              result.entry?.vf != null && result.entry.vt != null
                ? `${result.entry.vf}–${result.entry.vt - 1}`
                : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </div>
        </div>
        <AiBadge />
        <ClaimsChip claims={claims} />
        <button
          type="button"
          className="entity-panel-close"
          data-testid="entity-panel-close"
          aria-label="关闭详情"
          onClick={onClose}
        >
          ✕
        </button>
      </header>

      {doubtItem ? <DoubtBadge item={doubtItem} /> : null}
      <nav className="entity-panel-tabs" data-testid="entity-panel-tabs" aria-label="详情页签">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={activeTab === t.id ? 'is-active' : undefined}
            data-testid={`entity-tab-${t.id}`}
            data-enabled={tabEnabled[t.id] ? 'true' : 'false'}
            disabled={!tabEnabled[t.id]}
            aria-disabled={!tabEnabled[t.id]}
            onClick={() => {
              if (tabEnabled[t.id]) setTab(t.id);
            }}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <div className="entity-panel-body" data-testid="entity-panel-body" data-tab={activeTab}>
        {activeTab === 'overview' ? (
          <>
            <NowCard
              year={year}
              result={result}
              nameAtT={currentName}
              parents={result.parentChainAtT}
            />
            <NameLineageSwimlane
              lineage={result.lineage}
              changes={result.changes}
              year={year}
              onSelectYear={onYearChange}
              onSelectUnit={onOpenEntity}
            />
          </>
        ) : null}

        {activeTab === 'lineage' ? (
          <>
            <NameLineageSwimlane
              lineage={result.lineage}
              changes={result.changes}
              year={year}
              onSelectYear={onYearChange}
              onSelectUnit={onOpenEntity}
            />
            <ShapeFilmstrip
              lineage={result.lineage}
              year={year}
              faces={store.faces}
              onSelectYear={onYearChange}
            />
            <ChangeEventList changes={result.changes} onSelectYear={onYearChange} />
          </>
        ) : null}

        {activeTab === 'affiliation' ? (
          <>
            <ParentStairs
              parentLinks={result.parentLinks}
              parentChainAtT={result.parentChainAtT}
              index={store.index}
              year={year}
            />
            <HomonymPanel
              name={titleName}
              homonyms={result.homonyms}
              samePlace={result.samePlaceDifferentNames}
              onOpenEntity={onOpenEntity}
            />
          </>
        ) : null}

        {activeTab === 'econ' ? (
          <div className="entity-econ-card" data-testid="entity-econ-tab">
            <p>
              <strong>{currentName}</strong> · {year} 年物价与货币参照
            </p>
            {econPriceEval.hasAnyReliableData ? (
              <>
                <p>
                  断面：{econPriceEval.yearLabel}（{econPriceEval.region}）
                </p>
                {econPriceEval.methods.rice ? (
                  <p data-testid="entity-econ-rice">
                    🍚 米价法：1 {CURRENCY_UNIT_LABELS[econPriceEval.inputUnit]} ≈{' '}
                    {formatIntervalRmb(econPriceEval.methods.rice.rmb)}（约{' '}
                    {formatIntervalUsd(econPriceEval.methods.rice.usdNominal)}，名义汇率）
                  </p>
                ) : null}
                {econPriceEval.methods.wage ? (
                  <p data-testid="entity-econ-wage">
                    🛠 工资法：1 {CURRENCY_UNIT_LABELS[econPriceEval.inputUnit]} ≈{' '}
                    {formatIntervalRmb(econPriceEval.methods.wage.rmb)}（约{' '}
                    {formatIntervalUsd(econPriceEval.methods.wage.usdNominal)}，名义汇率）
                  </p>
                ) : (
                  <p>🛠 工资法：无可靠数据（{econPriceEval.methodUnavailableReasons.wage}）</p>
                )}
              </>
            ) : (
              <p>
                <strong>无可靠数据</strong>：{year}{' '}
                年不在已收录物价断面内（绝不插值或外推），可打开物价卡浏览其他断面或使用换算器。
              </p>
            )}
            <button
              type="button"
              className="entity-econ-open-btn"
              data-testid="entity-econ-open-price"
              onClick={() =>
                openPriceCard({
                  tab: 'card',
                  presetId: econPriceEval.presetId,
                })
              }
            >
              打开物价卡与换算器
            </button>
          </div>
        ) : null}

        {activeTab === 'events' ? (
          <ChangeEventList changes={result.changes} onSelectYear={onYearChange} />
        ) : null}

        {activeTab === 'sources' ? <SourceList sources={sources} /> : null}
      </div>

      {/* Always keep SourceList + AiBadge discoverable when data exists (acceptance). */}
      {sources.length > 0 && activeTab !== 'sources' ? (
        <details className="entity-panel-sources-peek" data-testid="entity-sources-peek">
          <summary>来源摘要</summary>
          <SourceList sources={sources} />
        </details>
      ) : null}
    </aside>
  );
}

export default EntityPanel;
