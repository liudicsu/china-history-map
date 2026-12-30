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

/** 图例说明（谭图借面年份逐字不变）。 */
const LEGEND_KEY = '实心为有依据，斜线为借 1111 谭图';
/** TR-101：本年有借本政权 CHGIS 面时，说明改写，逐条标注另见「借 YYYY CHGIS（非本年实测）」。 */
const LEGEND_KEY_WITH_CHGIS = '实心为有依据，斜线为借图（谭图或 CHGIS 邻年面，非本年实测）';

export function TerritoryLegend({ index, year }: { index: TerritoryIndex | null; year: number }) {
  if (index === null) return null;
  const painted = paintedRegimes(index, year);
  const { neighbors, missing } = legendWithoutTerritoryGroups(index, year, displayCapitalName);
  return (
    <div
      className="territory-legend"
      data-testid="territory-legend"
      role="region"
      aria-label="疆域图例"
      tabIndex={0}
    >
      <div>{year} 年</div>
      <div data-testid="territory-legend-key">
        {painted.some((item) => item.kind === 'borrowed' && item.source === 'chgis')
          ? LEGEND_KEY_WITH_CHGIS
          : LEGEND_KEY}
      </div>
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
