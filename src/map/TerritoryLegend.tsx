import { missingRegimeIds, type TerritoryIndex } from './territory';

export function TerritoryLegend({ index, year }: { index: TerritoryIndex | null; year: number }) {
  if (index === null) return null;
  const missingCount = missingRegimeIds(index, year).length;
  return (
    <div className="territory-legend" data-testid="territory-legend">
      <div>{year} 年</div>
      {missingCount > 0 && (
        <div>
          <span className="legend-hatch" aria-hidden />
          缺数据（暂无疆域几何，以都城标示）：{missingCount} 个政权
        </div>
      )}
      <div>
        <span className="legend-tribal" aria-hidden />
        部族地区（无政权数据）
      </div>
    </div>
  );
}
