import type { ClaimChip } from './panel-sources';

type Props = { claims: ClaimChip[] };

export function ClaimsChip({ claims }: Props) {
  if (claims.length === 0) {
    return (
      <div className="claims-chip-row" data-testid="claims-chip" data-empty="true">
        <span className="claims-chip is-muted">无额外主张标签</span>
      </div>
    );
  }
  return (
    <div className="claims-chip-row" data-testid="claims-chip">
      {claims.map((c) => (
        <span key={c.id} className="claims-chip">
          {c.label}
        </span>
      ))}
    </div>
  );
}

export default ClaimsChip;
