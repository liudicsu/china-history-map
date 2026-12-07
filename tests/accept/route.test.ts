/**
 * M4 4.6 route acceptance — path & border only; never assert numeric days
 * while speed-song.yaml rules stay empty (TASKS 验收 M4 / DATA §8).
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { buildRouteGraphBundle } from '../../scripts/lib/routes/load';
import { findRoute } from '../../src/routes/pathfind';
import { resolvePlace } from '../../src/routes/graph';
import {
  ROUTE_DAYS_UNAVAILABLE,
  formatRouteDaysLabel,
  hasLiveSpeedRules,
} from '../../src/routes/speed';

const repo = resolve(fileURLToPath(import.meta.url), '../../..');

function graph() {
  return buildRouteGraphBundle(repo);
}

describe('Route graph @m4 4.6', () => {
  it('keeps speed-song.yaml rules empty (no invented 程限)', () => {
    const raw = readFileSync(join(repo, 'data-src/routes/speed-song.yaml'), 'utf8');
    const parsed = parse(raw) as { rules?: unknown };
    expect(parsed.rules).toEqual([]);
    expect(hasLiveSpeedRules([])).toBe(false);
    expect(formatRouteDaysLabel({ rules: [], days: [12, 18] })).toBe(ROUTE_DAYS_UNAVAILABLE);
  });

  it('A1 开封→杭州, 1100, grain-barge via 汴河—泗州—淮南—扬州—京口—江南, 1200–1300 km', () => {
    const g = graph();
    const r = findRoute(g, {
      from: resolvePlace('开封'),
      to: resolvePlace('杭州'),
      year: 1100,
      traveler: 'grain-barge',
      borderRules: false,
    });
    expect(r.ok).toBe(true);
    expect(r.nodes).toContain('node:kaifeng');
    expect(r.nodes).toContain('node:sizhou');
    expect(r.nodes).toContain('node:yangzhou');
    expect(r.nodes).toContain('node:jingkou');
    expect(r.nodes).toContain('node:hangzhou');
    expect(r.edgeIds.some((id) => id.includes('bian-he') || id.includes('canal-bian'))).toBe(true);
    expect(r.edgeIds.some((id) => id.includes('huainan'))).toBe(true);
    expect(r.edgeIds.some((id) => id.includes('jiangnan'))).toBe(true);
    expect(r.lengthKm).toBeGreaterThanOrEqual(1200);
    expect(r.lengthKm).toBeLessThanOrEqual(1300);
    // no numeric days asserted
    expect(formatRouteDaysLabel({ rules: [], days: [r.lengthKm / 50, r.lengthKm / 40] })).toBe(
      ROUTE_DAYS_UNAVAILABLE,
    );
  });

  it("A1' 开封→杭州, 1135, borderRules=off — no 汴河 edges", () => {
    const g = graph();
    const r = findRoute(g, {
      from: resolvePlace('开封'),
      to: resolvePlace('杭州'),
      year: 1135,
      traveler: 'official',
      borderRules: false,
    });
    expect(r.ok).toBe(true);
    expect(r.edgeIds.some((id) => id.includes('bian'))).toBe(false);
    const bianEdges = g.edges.filter(
      (e) => e.geomRef === 'work:bian-he' || e.id.includes('bian-he'),
    );
    for (const e of bianEdges) {
      expect(r.edgeIds.includes(e.id)).toBe(false);
    }
  });

  it('S11 临安→中都, 1170, official, borderRules=on — xuyi+sizhou, one Song–Jin crossing', () => {
    const g = graph();
    const on = findRoute(g, {
      from: resolvePlace('临安'),
      to: resolvePlace('中都'),
      year: 1170,
      traveler: 'official',
      borderRules: true,
    });
    expect(on.ok).toBe(true);
    expect(on.nodes).toContain('node:xuyi');
    expect(on.nodes).toContain('node:sizhou');
    expect(on.crossings.length).toBe(1);
    expect(on.crossings[0]?.ruleId).toBe('border:song-jin-1142-1234');

    const off = findRoute(g, {
      from: resolvePlace('临安'),
      to: resolvePlace('中都'),
      year: 1170,
      traveler: 'official',
      borderRules: false,
    });
    expect(off.ok).toBe(true);
    // other crossings allowed — direct edge preferred
    expect(off.edgeIds).toContain('edge:post-linan-zhongdu-direct');
  });

  it('B1 长安→成都 via 剑门关; block → costlier low-confidence detour', () => {
    const g = graph();
    const via = findRoute(g, {
      from: resolvePlace('京兆府'),
      to: resolvePlace('成都'),
      year: 1000,
      traveler: 'official',
      borderRules: false,
    });
    expect(via.ok).toBe(true);
    expect(via.nodes).toContain('node:jianmen');

    const detour = findRoute(g, {
      from: resolvePlace('京兆府'),
      to: resolvePlace('成都'),
      year: 1000,
      traveler: 'official',
      borderRules: false,
      blockedNodes: ['node:jianmen'],
    });
    expect(detour.ok).toBe(true);
    expect(detour.nodes).not.toContain('node:jianmen');
    expect(detour.cost).toBeGreaterThan(via.cost);
    expect(detour.confidence).toBe('low');
    expect(detour.edgeIds.some((id) => id.includes('offroad'))).toBe(true);
  });

  it('p95 route compute ≤ 300 ms over 20 random OD pairs', () => {
    const g = graph();
    // ensure offroad chord present like production build
    if (!g.edges.some((e) => e.id === 'edge:offroad-changan-chengdu')) {
      g.edges.push({
        id: 'edge:offroad-changan-chengdu',
        a: 'node:changan',
        b: 'node:chengdu',
        mode: 'offroad',
        valid: [[960, 1127]],
        lengthKm: 720,
        climbM: 2800,
        confidence: 'low',
        sources: [
          {
            id: 'yuanfeng-jiuyu-zhi',
            license: 'LicenseRef-citation-only',
            kind: 'estimate',
            locator: 'test fixture',
          },
        ],
      });
    }
    const ids = g.nodes.map((n) => n.id);
    const times: number[] = [];
    for (let i = 0; i < 20; i++) {
      const a = ids[i % ids.length]!;
      const b = ids[(i * 3 + 1) % ids.length]!;
      const year = 1000 + (i % 17) * 10;
      const t0 = performance.now();
      findRoute(g, { from: a, to: b, year, traveler: 'official', borderRules: i % 2 === 0 });
      times.push(performance.now() - t0);
    }
    times.sort((x, y) => x - y);
    const p95 = times[Math.min(times.length - 1, Math.floor(times.length * 0.95))]!;
    expect(p95).toBeLessThanOrEqual(300);
  });
});
