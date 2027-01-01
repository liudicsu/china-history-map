import { strengthDisplay, type Campaign } from './load';

/** TR-224：战役类型枚举 → 面向读者的中文。 */
const CAMPAIGN_KIND_LABELS: Readonly<Record<string, string>> = {
  battle: '战役',
  campaign: '征战',
  siege: '围城',
};

function campaignKindLabel(kind: string): string {
  return CAMPAIGN_KIND_LABELS[kind] ?? '战事';
}

function stepSideLabel(
  campaign: Campaign,
  sideIndex: number,
  regimeNames?: ReadonlyMap<string, string>,
): string {
  const side = campaign.sides[sideIndex];
  if (!side) return '参战方';
  return regimeNames?.get(side.regime) ?? '参战方';
}

export function CampaignPanel({
  campaign,
  onClose,
  regimeNames,
}: {
  campaign: Campaign;
  onClose: () => void;
  /** regime id → 政权中文名（来自疆域索引）；缺失时不回显内部 id。 */
  regimeNames?: ReadonlyMap<string, string>;
}) {
  const dateLabel = Array.isArray(campaign.date)
    ? `${campaign.date[0].y}–${campaign.date[1].y}`
    : String(campaign.date.y);

  return (
    <aside
      className="campaign-panel"
      data-testid="campaign-panel"
      data-campaign={campaign.id}
      aria-label="战役"
    >
      <header className="campaign-panel-head">
        <div>
          <h2 data-testid="campaign-panel-title">{campaign.name}</h2>
          <div className="campaign-panel-sub">
            {campaignKindLabel(campaign.kind)} · {dateLabel}
            {campaign.present ? ` · ${campaign.present}` : ''}
          </div>
        </div>
        <button
          type="button"
          data-testid="campaign-panel-close"
          aria-label="关闭"
          onClick={onClose}
        >
          ✕
        </button>
      </header>

      <section data-testid="campaign-sides">
        <h3>双方</h3>
        <ul>
          {campaign.sides.map((side, i) => (
            <li key={`${side.regime}-${i}`}>
              <strong data-regime-id={side.regime}>
                {regimeNames?.get(side.regime) ?? '未注明政权'}
              </strong>
              {side.commander ? ` · ${side.commander}` : ''}
              <div data-testid={`campaign-strength-${i}`}>兵力：{strengthDisplay(side)}</div>
            </li>
          ))}
        </ul>
      </section>

      <section data-testid="campaign-steps">
        <h3>步骤</h3>
        <ol>
          {campaign.steps.map((step, i) => (
            <li key={i}>
              <span data-testid={`campaign-step-${i}`}>
                [{stepSideLabel(campaign, step.side, regimeNames)}] {step.action}
                {step.from || step.to
                  ? `（${[step.from, step.to].filter(Boolean).join('→')}）`
                  : ''}
                {!step.geom ? ' · 暂缺确切行军路线' : ''}
              </span>
            </li>
          ))}
        </ol>
      </section>

      {campaign.outcome ? (
        <p className="campaign-outcome" data-testid="campaign-outcome">
          {campaign.outcome}
        </p>
      ) : null}
    </aside>
  );
}
