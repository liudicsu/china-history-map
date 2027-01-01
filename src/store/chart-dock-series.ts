import type { ChartSeriesId } from './chart-dock';

export const DEFAULT_GLOBAL_SERIES: readonly ChartSeriesId[] = [
  'global:caoyun',
  'global:ge-temp-pls',
  'global:maddison-gdppc',
] as const;

export const PINNABLE_GLOBALS: readonly { id: ChartSeriesId; label: string }[] = [
  { id: 'global:caoyun', label: '全国漕粮' },
  { id: 'global:ge-temp-pls', label: '温度距平' },
] as const;
