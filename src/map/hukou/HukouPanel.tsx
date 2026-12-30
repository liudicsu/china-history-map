import {
  CHONGNING_KOU_QUALITY_CLAIM,
  HUKOU_HOUSEHOLD_RAMPS,
  HUKOU_KOU_PER_HU_COLORS,
  KOU_PER_HU_WARNING_THRESHOLD,
  type HukouLayerMode,
  type HukouSnapshotData,
  type HukouSnapshotSelection,
} from './model';
import './hukou.css';

export type HukouPanelProps = {
  selection: HukouSnapshotSelection;
  snapshot: HukouSnapshotData | null;
  mode: HukouLayerMode;
  onModeChange: (mode: HukouLayerMode) => void;
  onClose: () => void;
};

function fmtInt(n: number | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return n.toLocaleString('zh-CN');
}

export function HukouPanel({ selection, snapshot, mode, onModeChange, onClose }: HukouPanelProps) {
  const topRows = snapshot
    ? (snapshot.prefectures.length > 0 ? snapshot.prefectures : snapshot.circuits).slice(0, 6)
    : [];

  return (
    <aside className="hukou-panel" data-testid="hukou-panel" aria-label="户口密度图层面板">
      <header className="hukou-panel-head">
        <div>
          <strong className="hukou-panel-title">户口密度</strong>
          <span
            className={`hukou-badge hukou-badge--${selection.status}`}
            data-testid="hukou-snapshot-badge"
            data-snapshot-year={selection.snapshotYear ?? ''}
          >
            {selection.badgeText}
          </span>
        </div>
        <button
          type="button"
          className="hukou-close-btn"
          onClick={onClose}
          aria-label="关闭户口图层"
        >
          ×
        </button>
      </header>

      <p className="hukou-reason" data-testid="hukou-snapshot-reason">
        {selection.reason}
      </p>

      {selection.status === 'no-data' || !snapshot ? (
        <div className="hukou-empty" data-testid="hukou-no-data">
          当前年份无户口断面数据（现有北宋断面：{selection.availableYears.join('、') || '无'}）。
        </div>
      ) : (
        <>
          <div className="hukou-mode-bar" role="group" aria-label="户口图层模式">
            <button
              type="button"
              data-testid="hukou-mode-households"
              className={mode === 'households' ? 'is-active' : ''}
              onClick={() => onModeChange('households')}
            >
              户口分级设色
            </button>
            <button
              type="button"
              data-testid="hukou-mode-toggle"
              className={mode === 'kou-per-hu' ? 'is-active' : ''}
              onClick={() => onModeChange('kou-per-hu')}
            >
              户均口数质检
            </button>
          </div>

          <div className="hukou-meta">{snapshot.datasetLabel}</div>

          {snapshot.national && (
            <div className="hukou-national" data-testid="hukou-national-summary">
              <span>全国登记总户：{fmtInt(snapshot.national.totalHu)} 户</span>
              <span>全国登记口数：{fmtInt(snapshot.national.kou)} 口</span>
              {snapshot.national.kouPerHu != null && (
                <span>全国户均：{snapshot.national.kouPerHu.toFixed(2)} 口/户</span>
              )}
            </div>
          )}

          {mode === 'households' ? (
            <div className="hukou-legend" data-testid="hukou-legend">
              <div className="hukou-legend-label">
                {snapshot.snapshotYear === 1080
                  ? '分级设色：主户 / 客户分列（不与崇宁总户混算）'
                  : '分级设色：总户（路 / 府州分级，不编造下级拆分）'}
              </div>
              <div className="hukou-swatches">
                {HUKOU_HOUSEHOLD_RAMPS.map((c) => (
                  <span key={c} className="hukou-swatch" style={{ background: c }} />
                ))}
              </div>
              <div className="hukou-circle-note">
                {snapshot.hasKouData
                  ? '比例圆：圆面积 ∝ 登记口数（半径 ∝ √口数），红圈标示户均 < 2 口'
                  : '本断面（1080 元丰）仅载主户与客户，无口数记录，不绘比例圆'}
              </div>
            </div>
          ) : (
            <div className="hukou-legend" data-testid="hukou-kou-per-hu-legend">
              {!snapshot.hasKouData ? (
                <div className="hukou-empty">
                  1080 元丰断面无口数记录，无法计算户均口数（不编造口数）。
                </div>
              ) : (
                <>
                  <div className="hukou-legend-label">户均口数（口 ÷ 总户）数据质量检查：</div>
                  <div className="hukou-quality-swatches">
                    <span>
                      <i style={{ background: HUKOU_KOU_PER_HU_COLORS.lowAlert }} />
                      &lt; {KOU_PER_HU_WARNING_THRESHOLD}（提示漏报/男口说）
                    </span>
                    <span>
                      <i style={{ background: HUKOU_KOU_PER_HU_COLORS.moderate }} />
                      2–3
                    </span>
                    <span>
                      <i style={{ background: HUKOU_KOU_PER_HU_COLORS.normal }} />
                      3–4
                    </span>
                    <span>
                      <i style={{ background: HUKOU_KOU_PER_HU_COLORS.high }} />≥ 4
                    </span>
                  </div>
                </>
              )}
            </div>
          )}

          {snapshot.lowKouPerHuRecords.length > 0 && (
            <div className="hukou-quality-warning" data-testid="hukou-quality-warning">
              <strong>
                数据质量提示：{snapshot.lowKouPerHuRecords.length} 个路/府州户均口数 &lt;{' '}
                {KOU_PER_HU_WARNING_THRESHOLD}
              </strong>
              <p>{CHONGNING_KOU_QUALITY_CLAIM}</p>
            </div>
          )}

          {topRows.length > 0 && (
            <table className="hukou-table" data-testid="hukou-records-table">
              <thead>
                <tr>
                  <th>政区</th>
                  {snapshot.snapshotYear === 1080 ? (
                    <>
                      <th>主户</th>
                      <th>客户</th>
                    </>
                  ) : (
                    <>
                      <th>总户</th>
                      <th>口数</th>
                      <th>户均</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {topRows.map((r) => (
                  <tr key={r.key} className={r.lowKouPerHuFlag ? 'is-low-ratio' : ''}>
                    <td>{r.nameSimplified}</td>
                    {snapshot.snapshotYear === 1080 ? (
                      <>
                        <td>{fmtInt(r.zhuhu)}</td>
                        <td>{fmtInt(r.kehu)}</td>
                      </>
                    ) : (
                      <>
                        <td>{fmtInt(r.totalHu)}</td>
                        <td>{fmtInt(r.kou)}</td>
                        <td>{r.kouPerHu != null ? r.kouPerHu.toFixed(2) : '—'}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </aside>
  );
}
