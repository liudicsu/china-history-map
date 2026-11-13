import { displayCapitalName } from './capital-display';
import { paintedRegimes, regimesWithoutTerritory, type TerritoryIndex } from './territory';

export function TerritoryLegend({ index, year }: { index: TerritoryIndex | null; year: number }) {
  if (index === null) return null;
  const painted = paintedRegimes(index, year);
  const without = regimesWithoutTerritory(index, year, displayCapitalName);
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
      {without.length > 0 && (
        <div data-testid="territory-legend-no-territory">
          <div>本年无疆域数据（不是没有政权）</div>
          <ul className="legend-no-territory-list">
            {without.map((item) => (
              <li key={item.regimeId} data-regime-id={item.regimeId}>
                {item.capitals.length > 0
                  ? `${item.regimeName}：${item.capitals.map((capital) => capital.name).join('、')}`
                  : item.regimeName}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
