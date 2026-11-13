import { borrowedRegimes, missingRegimeIds, type TerritoryIndex } from './territory';

export function TerritoryLegend({ index, year }: { index: TerritoryIndex | null; year: number }) {
  if (index === null) return null;
  const missingCount = missingRegimeIds(index, year).length;
  const borrowed = borrowedRegimes(index, year);
  return (
    <div className="territory-legend" data-testid="territory-legend">
      <div>{year} 年</div>
      {missingCount > 0 && (
        <div>
          <span className="legend-hatch" aria-hidden />
          缺数据（暂无疆域几何，以都城标示）：{missingCount} 个政权
        </div>
      )}
      {/* TR-69：按政权分行，政权色斜线 + 虚线框；标注取本年所在窗。 */}
      {borrowed.map((item) => (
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
      ))}
      <div>
        <span className="legend-tribal" aria-hidden />
        部族地区（无政权数据）
      </div>
    </div>
  );
}
