/**
 * TASKS 4.6 fallback while TASKS 4.0 leaves Song 程限 unset:
 * assert days UI copy is the unavailable string; do not assert numeric days.
 * Full path/length/crossing accepts land with the road network in later 4.x tickets.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { ROUTE_DAYS_UNAVAILABLE, formatRouteDaysLabel } from '../../src/routes/speed';

const repo = resolve(fileURLToPath(import.meta.url), '../../..');

describe('@m4 route days fallback (TASKS 4.0 unset)', () => {
  it('does not assert numeric days while speed-song.yaml has no live rules', () => {
    const doc = parse(readFileSync(join(repo, 'data-src/routes/speed-song.yaml'), 'utf8')) as {
      rules: unknown[];
    };
    expect(doc.rules).toEqual([]);
    // DESIGN § / DATA §8: UI days cell
    expect(formatRouteDaysLabel({ rules: doc.rules as never, days: [1, 99] })).toBe(
      ROUTE_DAYS_UNAVAILABLE,
    );
    expect(ROUTE_DAYS_UNAVAILABLE).toBe('暂无可靠程限数据');
  });
});
