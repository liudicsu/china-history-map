/**
 * TR-69：借图标注统一写法（按窗口，不再写「邻年近似」）。构建（要素 approx、索引 label）与前端图例共用。
 * 本模块不得引入其他依赖（构建图会扫描它）。
 */
export type BorrowSource = 'tan' | 'chgis';

/**
 * TR-101：同政权借本政权 CHGIS 面另标「借 YYYY CHGIS（非本年实测）」，与谭图借面区分；
 * 不传 source（或传 'tan'）时输出与 TR-69 逐字相同。
 */
export function borrowDisplayLabel(tanYear: number, source: BorrowSource = 'tan'): string {
  return source === 'chgis'
    ? `借 ${tanYear} CHGIS（非本年实测）`
    : `借 ${tanYear} 谭图（非本年实测）`;
}
