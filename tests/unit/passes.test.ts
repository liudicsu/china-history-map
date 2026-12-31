import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { parsePassSelParam, parsePitchParam } from '../../src/map/passes/url';
import { buildPassesBundle, loadPasses } from '../../scripts/lib/passes';

const ROOT = join(import.meta.dirname, '../..');

describe('pass URL (TR-174)', () => {
  it('parses sel=pass:jianmen', () => {
    expect(parsePassSelParam('?sel=pass:jianmen&terrain=1')).toBe('pass:jianmen');
    expect(parsePassSelParam('?sel=unit:x')).toBeNull();
    expect(parsePassSelParam('')).toBeNull();
  });

  it('parses pitch p=', () => {
    expect(parsePitchParam('?p=60')).toBe(60);
    expect(parsePitchParam('?p=90')).toBeNull();
    expect(parsePitchParam('')).toBeNull();
  });
});

describe('pass YAML MVP four (TR-174)', () => {
  it('loads exactly four passes with required fields and Pass.schema', () => {
    const { passes, issues } = loadPasses(ROOT);
    expect(issues.filter((i) => i.level === 'error')).toEqual([]);
    expect(passes.map((p) => p.id).sort()).toEqual([
      'pass:jianmen',
      'pass:juyong',
      'pass:tongguan',
      'pass:yanmen',
    ]);
    for (const pass of passes) {
      expect(pass.type).toBe('pass');
      expect(pass.confidence).toBe('medium');
      const versions = pass.versions as unknown[];
      const profileLine = pass.profileLine as unknown[];
      const whyHere = pass.whyHere as unknown[];
      const battles = pass.battles as unknown[];
      expect(Array.isArray(versions) && versions.length >= 1).toBe(true);
      expect(pass.cameraPreset).toBeTruthy();
      expect(Array.isArray(profileLine) && profileLine.length >= 2).toBe(true);
      expect(profileLine.length).toBeLessThanOrEqual(5);
      expect(Array.isArray(whyHere) && whyHere.length >= 2).toBe(true);
      expect(Array.isArray(battles)).toBe(true);
      expect(pass.aiGenerated).toBe(true);
    }
    const bundle = buildPassesBundle(passes);
    expect(bundle.passes).toHaveLength(4);
  });

  it('does not invent a fifth pass file', () => {
    const names = readdirSync(join(ROOT, 'data-src/passes')).filter((n) => /\.ya?ml$/i.test(n));
    expect(names).toHaveLength(4);
  });

  it('cites community/map coords honestly (not State Council as coordinate publisher)', () => {
    const jianmen = parseYaml(readFileSync(join(ROOT, 'data-src/passes/jianmen.yaml'), 'utf8')) as {
      confidence: string;
      versions: { lng: number; lat: number }[];
      wikidata: string;
      sources: { id: string; locator: string }[];
    };
    expect(jianmen.wikidata).toBe('Q6191827');
    expect(jianmen.confidence).toBe('medium');
    expect(jianmen.versions[0]?.lng).toBeCloseTo(105.56333, 4);
    expect(jianmen.versions[0]?.lat).toBeCloseTo(32.21306, 4);
    expect(jianmen.sources.some((s) => s.id.includes('zhwiki'))).toBe(true);
    expect(jianmen.sources.some((s) => s.locator.includes('不含'))).toBe(true);

    const tongguan = parseYaml(
      readFileSync(join(ROOT, 'data-src/passes/tongguan.yaml'), 'utf8'),
    ) as { versions: { lng: number; lat: number; from: number }[]; sources: { id: string }[] };
    expect(tongguan.versions[0]?.lng).toBeCloseTo(110.28981, 4);
    expect(tongguan.versions[0]?.lat).toBeCloseTo(34.603203, 4);
    expect(tongguan.versions[0]?.from).toBe(691);
    expect(tongguan.sources.some((s) => s.id.includes('bigemap'))).toBe(true);

    const yanmen = parseYaml(readFileSync(join(ROOT, 'data-src/passes/yanmen.yaml'), 'utf8')) as {
      versions: { from: number; lng: number; lat: number; note?: string }[];
      sources: { id: string; locator: string }[];
    };
    expect(yanmen.versions[0]?.from).toBe(960);
    expect(yanmen.versions[0]?.lng).toBeCloseTo(112.86333, 4);
    expect(yanmen.versions[0]?.lat).toBeCloseTo(39.18694, 4);
    expect(yanmen.versions[0]?.note ?? '').toMatch(/西陉/);
    expect(yanmen.versions[0]?.note ?? '').toMatch(/未钉/);
    expect(yanmen.sources.some((s) => s.id === 'zhwiki-community-coords')).toBe(true);
    expect(
      yanmen.sources.some(
        (s) => s.id === 'zhwiki-community-coords' && s.locator.includes('雁门关」条目'),
      ),
    ).toBe(true);
    expect(yanmen.sources.every((s) => !s.locator.includes('山西国保列表」社区坐标'))).toBe(true);
    expect(
      yanmen.sources.some((s) => s.id === 'shanxi-difangzhi-yanmen' && s.locator.includes('西陉')),
    ).toBe(true);
  });
});
