/**
 * Song speed table helpers (DATA §8 / TASKS 4.0).
 *
 * Until `data-src/routes/speed-song.yaml` has sourced live rules, route days
 * must display {@link ROUTE_DAYS_UNAVAILABLE} — never invent li/day numbers.
 */

import type { SpeedRule } from '../../schema/types';

/** DATA §8 / TASKS 4.6 fallback copy when Song 程限 sources are unset. */
export const ROUTE_DAYS_UNAVAILABLE = '暂无可靠程限数据';

/** Model-estimate label required by DATA §8 when live rules eventually exist. */
export const ROUTE_DAYS_MODEL_ESTIMATE_SUFFIX = '（模型估计）';

export function hasLiveSpeedRules(rules: readonly SpeedRule[] | null | undefined): boolean {
  return Array.isArray(rules) && rules.length > 0;
}

/**
 * Format the days cell for a route result panel.
 * With no live Song speed rules, always returns {@link ROUTE_DAYS_UNAVAILABLE}
 * even if a numeric estimate was computed upstream.
 */
export function formatRouteDaysLabel(options: {
  rules?: readonly SpeedRule[] | null;
  /** Inclusive day range when a sourced speed table is live. */
  days?: readonly [number, number] | null;
}): string {
  if (!hasLiveSpeedRules(options.rules) || options.days == null) {
    return ROUTE_DAYS_UNAVAILABLE;
  }
  const [lo, hi] = options.days;
  if (lo === hi) return `约 ${lo} 天${ROUTE_DAYS_MODEL_ESTIMATE_SUFFIX}`;
  return `约 ${lo}–${hi} 天${ROUTE_DAYS_MODEL_ESTIMATE_SUFFIX}`;
}
