import { subYearBadges, type TerritoryIndex } from './territory';

export function SubYearBadges({ index, year }: { index: TerritoryIndex | null; year: number }) {
  if (index === null) return null;
  const badges = subYearBadges(index, year);
  if (badges.length === 0) return null;
  return (
    <ul className="subyear-badges" data-testid="subyear-badges" aria-label="年内短暂政权">
      {badges.map((badge) => (
        <li key={badge.regimeId} data-regime-id={badge.regimeId}>
          {badge.label}
        </li>
      ))}
    </ul>
  );
}
