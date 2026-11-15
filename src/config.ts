// TR-93：半开区间 [907, 1369) → 闭区间 YEAR_RANGE 907–1368，使已画的 1280–1368 疆域可选。
export const MVP_RANGE = [907, 1369] as const;

// v1 覆盖上限；仍存续至其后的政权 end 取此值并标 endBeyondCoverage。
export const COVERAGE_END_YEAR = 1911;

const envBuildKind =
  import.meta.env?.BUILD_KIND ??
  (typeof process !== 'undefined' ? process.env.BUILD_KIND : undefined);

export const BUILD_KIND: 'preview' | 'release' = envBuildKind === 'release' ? 'release' : 'preview';
