import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import {
  ROUTE_DAYS_UNAVAILABLE,
  formatRouteDaysLabel,
  hasLiveSpeedRules,
} from '../../src/routes/speed';
import type { SpeedRule } from '../../schema/types';

const repo = resolve(fileURLToPath(import.meta.url), '../../..');

describe('Song speed table @m4 4.0', () => {
  it('keeps speed-song.yaml free of unsourced live rules', () => {
    const raw = readFileSync(join(repo, 'data-src/routes/speed-song.yaml'), 'utf8');
    const parsed = parse(raw) as { rules?: unknown };
    expect(Array.isArray(parsed.rules)).toBe(true);
    expect(parsed.rules).toEqual([]);
  });

  it('shows 暂无可靠程限数据 when rules are empty (even if days were guessed)', () => {
    expect(hasLiveSpeedRules([])).toBe(false);
    expect(formatRouteDaysLabel({ rules: [], days: [18, 24] })).toBe(ROUTE_DAYS_UNAVAILABLE);
    expect(formatRouteDaysLabel({ rules: null, days: [10, 10] })).toBe(ROUTE_DAYS_UNAVAILABLE);
    expect(formatRouteDaysLabel({})).toBe(ROUTE_DAYS_UNAVAILABLE);
  });

  it('labels model estimates only when live sourced rules exist', () => {
    const sample: SpeedRule = {
      era: [960, 1279],
      mode: 'post',
      traveler: 'courier',
      li: [500, 500],
      source: { id: 'placeholder', license: 'PD' },
    };
    expect(hasLiveSpeedRules([sample])).toBe(true);
    expect(formatRouteDaysLabel({ rules: [sample], days: [18, 24] })).toBe(
      '约 18–24 天（模型估计）',
    );
  });
});
