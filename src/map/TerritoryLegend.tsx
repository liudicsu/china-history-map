import { displayCapitalName } from './capital-display';
import { legendWithoutTerritoryGroups } from './legend-groups';
import { paintedRegimes, type RegimeWithoutTerritory, type TerritoryIndex } from './territory';

function regimeList(items: RegimeWithoutTerritory[]) {
  return (
    <ul className="legend-no-territory-list">
      {items.map((item) => (
        <li key={item.regimeId} data-regime-id={item.regimeId}>
          {item.capitals.length > 0
            ? `${item.regimeName}：${item.capitals.map((capital) => capital.name).join('、')}`
            : item.regimeName}
        </li>
      ))}
    </ul>
  );
}

export function TerritoryLegend({ index, year }: { index: TerritoryIndex | null; year: number }) {
  if (index === null) return null;
  const painted = paintedRegimes(index, year);
  const { neighbors, missing } = legendWithoutTerritoryGroups(index, year, displayCapitalName);
  return (
    <div className="territory-legend" data-testid="territory-legend">
      <div>{year} 年</div>
      <div data-testid="territory-legend-key">实心为有依据，斜线为借 1111 谭图</div>
      {painted.map((item) =>
        item.kind === 'borrowed' ? (
          <div
            key={item.regimeId}
            data-testid="territory-legend-borrow"
            data-regime-id={item.regimeId}
          >
            <span
              className="legend-borrow"
              aria-hidden
              style={{ backgroundColor: item.color, borderColor: item.color }}
            />
            {item.name}：{item.label}
            {item.window ? `，${item.window.from}–${item.window.to}` : ''}
          </div>
        ) : (
          <div
            key={item.regimeId}
            data-testid="territory-legend-measured"
            data-regime-id={item.regimeId}
          >
            <span
              className="legend-solid"
              aria-hidden
              style={{ backgroundColor: item.color, borderColor: item.color }}
            />
            {item.name}
          </div>
        ),
      )}
      {neighbors.length > 0 && (
        <div data-testid="territory-legend-neighbors">
          <div>周边</div>
          {regimeList(neighbors)}
        </div>
      )}
      {missing.length > 0 && (
        <div data-testid="territory-legend-no-territory">
          <div>本年无疆域数据（不是没有政权）</div>
          {regimeList(missing)}
        </div>
      )}
    </div>
  );
}
