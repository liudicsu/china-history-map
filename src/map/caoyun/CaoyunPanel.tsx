import { DoubtBadge } from '@/app/DoubtBadge';
import { findDoubtForEntity, useReviewDoubt, type ReviewDoubtItem } from '@/data/review-doubt';
import {
  BIAN_HE_SOURCED_HUBS,
  BIAN_HE_WORK_ID,
  BIAN_HE_WAREHOUSE_CAVEAT,
  CAOYUN_TRANSPORT_COLORS,
  type CaoyunLegendStep,
  type CaoyunObservationPoint,
  type CaoyunYearResolution,
} from './model';
import './caoyun.css';

export type CaoyunPanelProps = {
  resolution: CaoyunYearResolution;
  series: readonly CaoyunObservationPoint[];
  legendSteps: readonly CaoyunLegendStep[];
  detailOpen: boolean;
  onToggleDetail: () => void;
  onClose: () => void;
  doubtMap?: ReadonlyMap<string, ReviewDoubtItem>;
};

function fmtWanShi(shi: number): string {
  return `${Math.round(shi / 10_000).toLocaleString('zh-CN')} 万石`;
}

function fmtTonsRange(lo: number, hi: number): string {
  return `${(lo / 10_000).toFixed(1)}–${(hi / 10_000).toFixed(1)} 万公吨`;
}

export function CaoyunPanel({
  resolution,
  series,
  legendSteps,
  detailOpen,
  onToggleDetail,
  onClose,
  doubtMap,
}: CaoyunPanelProps) {
  const resolvedDoubtMap = useReviewDoubt(doubtMap);
  const workDoubts = [BIAN_HE_WORK_ID, 'work:zhen-yang-chu-si-locks']
    .map((id) => findDoubtForEntity(resolvedDoubtMap, id))
    .filter((item): item is ReviewDoubtItem => item !== null);
  return (
    <aside className="caoyun-panel" data-testid="caoyun-panel" aria-label="汴河漕运流图面板">
      <header className="caoyun-panel-head">
        <div>
          <strong className="caoyun-panel-title">汴河漕运流图</strong>
          <span
            className={`caoyun-badge caoyun-badge--${resolution.status}`}
            data-testid="caoyun-data-year-badge"
          >
            {resolution.dataYearLabel}
          </span>
        </div>
        <button
          type="button"
          className="caoyun-close-btn"
          onClick={onClose}
          aria-label="关闭汴河漕运图层"
        >
          ×
        </button>
      </header>

      {workDoubts.map((item) => (
        <DoubtBadge key={item.entityId} item={item} compact />
      ))}
      <p className="caoyun-note" data-testid="caoyun-status-note">
        {resolution.statusNote}
      </p>

      <div className="caoyun-legend" data-testid="caoyun-legend">
        <div className="caoyun-mode-row">
          <span className="caoyun-mode-chip">
            <i
              className="caoyun-dash-swatch"
              style={{ borderTopColor: CAOYUN_TRANSPORT_COLORS.canal }}
            />
            运河漕运（藤黄 · 虚线表示治所折线示意）
          </span>
        </div>
        <div className="caoyun-legend-title">流量带宽度 ∝ √(年漕粮公吨)（双标石数 / 公吨）：</div>
        <ul className="caoyun-width-list">
          {legendSteps.map((step) => (
            <li key={step.shi}>
              <span
                className="caoyun-width-bar"
                style={{
                  height: `${Math.max(2, Math.round(step.widthPx))}px`,
                  background: CAOYUN_TRANSPORT_COLORS.canal,
                }}
              />
              <span>
                {step.shiLabel}（{step.tonsLabel}）
              </span>
            </li>
          ))}
        </ul>
        <div className="caoyun-speed-note" data-testid="caoyun-speed-notice">
          <span className="caoyun-schematic-tag">{resolution.speedBadge}</span>
          <span>
            粒子密度 ∝ 运量（当前 {resolution.particleCount} 枚）；{resolution.speedNotice}
          </span>
        </div>
      </div>

      <button
        type="button"
        className="caoyun-detail-toggle"
        data-testid="caoyun-detail-toggle"
        onClick={onToggleDetail}
      >
        {detailOpen ? '收起年运量序列与沿线仓储' : '点击线段或此处：查看年运量序列与沿线仓储'}
      </button>

      {detailOpen && (
        <div className="caoyun-detail" data-testid="caoyun-detail-panel">
          <h4>汴河岁漕年运量序列（song-caoyun-bian）</h4>
          <table className="caoyun-table" data-testid="caoyun-series-table">
            <thead>
              <tr>
                <th>年份</th>
                <th>石数</th>
                <th>公吨（估算区间）</th>
                <th>口径</th>
              </tr>
            </thead>
            <tbody>
              {series.map((p) => {
                const isActive = resolution.activeObservation?.year === p.year;
                return (
                  <tr key={`${p.year}-${p.shi}`} className={isActive ? 'is-active' : ''}>
                    <td>{p.yearLabel}</td>
                    <td>{fmtWanShi(p.shi)}</td>
                    <td>{fmtTonsRange(p.metricTons.lo, p.metricTons.hi)}</td>
                    <td>{p.kind === 'quota' ? '定额' : p.kind === 'shipped' ? '岁漕' : p.kind}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <h4>沿线节点与转运仓储</h4>
          <ul className="caoyun-hub-list" data-testid="caoyun-hubs-list">
            {BIAN_HE_SOURCED_HUBS.map((h) => (
              <li key={h.id}>
                <strong>{h.name}</strong>：{h.role}
              </li>
            ))}
          </ul>
          <p className="caoyun-caveat">{BIAN_HE_WAREHOUSE_CAVEAT}</p>
        </div>
      )}
    </aside>
  );
}
