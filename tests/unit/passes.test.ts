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
  it('loads exactly four passes with required fields', () => {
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

  it('pins Chinese heritage coords (not raw Wikidata-as-authority)', () => {
    const jianmen = parseYaml(readFileSync(join(ROOT, 'data-src/passes/jianmen.yaml'), 'utf8')) as {
      versions: { lng: number; lat: number }[];
      wikidata: string;
      sources: { id: string }[];
    };
    expect(jianmen.wikidata).toBe('Q6191827');
    expect(jianmen.versions[0]?.lng).toBeCloseTo(105.56333, 4);
    expect(jianmen.versions[0]?.lat).toBeCloseTo(32.21306, 4);
    expect(jianmen.sources.some((s) => s.id.includes('guobao'))).toBe(true);
  });
});
