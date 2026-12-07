import { strengthDisplay, type Campaign } from './load';

export function CampaignPanel({ campaign, onClose }: { campaign: Campaign; onClose: () => void }) {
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
            {campaign.kind} · {dateLabel}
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
              <strong>{side.regime}</strong>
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
                [{step.side}] {step.action}
                {step.from || step.to
                  ? `（${[step.from, step.to].filter(Boolean).join('→')}）`
                  : ''}
                {!step.geom ? ' · 无可靠几何' : ''}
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
