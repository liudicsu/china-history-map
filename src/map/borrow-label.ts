/**
 * TR-69：借图标注统一写法（按窗口，不再写「邻年近似」）。构建（要素 approx、索引 label）与前端图例共用。
 * 本模块不得引入其他依赖（构建图会扫描它）。
 */
export function borrowDisplayLabel(tanYear: number): string {
  return `借 ${tanYear} 谭图（非本年实测）`;
}
