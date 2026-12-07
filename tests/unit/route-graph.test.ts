import { describe, expect, it } from 'vitest';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRouteGraphBundle } from '../../scripts/lib/routes/load';

const repo = resolve(fileURLToPath(import.meta.url), '../../..');

describe('route graph build @m4', () => {
  it('emits two slices and canal edges from Work.status', () => {
    const g = buildRouteGraphBundle(repo);
    expect(g.slices.map((s) => s.id).sort()).toEqual(['northern-song', 'southern-song-jin']);
    const bian = g.edges.find((e) => e.geomRef === 'work:bian-he');
    expect(bian).toBeTruthy();
    expect(bian!.mode).toBe('canal');
    expect(bian!.valid.some(([a, b]) => a <= 1100 && 1100 < b)).toBe(true);
    expect(bian!.valid.some(([a, b]) => a <= 1135 && 1135 < b)).toBe(false);
    expect(g.borderRules.some((r) => r.id === 'border:song-jin-1142-1234')).toBe(true);
    expect(g.nodes.some((n) => n.id === 'node:xuyi')).toBe(true);
    expect(g.nodes.some((n) => n.id === 'node:sizhou')).toBe(true);
  });
});
