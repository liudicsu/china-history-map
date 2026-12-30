import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { collectSources, renderAttribution } from '../../scripts/build/attribution';

const temporaryRoots: string[] = [];

function makeRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'china-history-map-attribution-'));
  temporaryRoots.push(root);
  return root;
}

afterEach(() => {
  for (const root of temporaryRoots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe('attribution', () => {
  it('renders source ids, source licenses and the package license', () => {
    const root = makeRoot();
    const packageDir = join(root, 'public', 'data', 'core');
    mkdirSync(packageDir, { recursive: true });

    writeFileSync(
      join(packageDir, 'SOURCES.json'),
      JSON.stringify(
        [
          {
            file: 'regimes.json',
            sources: [
              {
                id: 'tgaz',
                license: 'CC BY-NC 4.0',
                url: 'https://example.org/tgaz',
                version: '2018',
              },
              {
                id: 'tgaz',
                license: 'CC BY-NC 4.0',
                url: 'https://example.org/tgaz',
                version: '2018',
              },
            ],
            builtAt: '2026-10-22T00:00:00Z',
            script: 'scripts/build/regimes.ts',
          },
        ],
        null,
        2,
      ),
      'utf8',
    );

    const markdown = renderAttribution(collectSources(root));

    expect(markdown).toContain('tgaz');
    expect(markdown).toContain('CC BY-NC 4.0');
    expect(markdown).toContain('CC-BY-NC-4.0');
    expect(markdown).toContain('regimes.json');
  });

  it('@m1 documents LicenseRef-citation-only before required attribution', () => {
    const markdown = renderAttribution(collectSources(makeRoot()));

    const citationHeading = '## 仅引事实的二手著作 / Citation-only secondary works';
    expect(markdown).toContain(citationHeading);
    expect(markdown).toContain('LicenseRef-citation-only');
    expect(markdown.indexOf(citationHeading)).toBeGreaterThan(markdown.indexOf('## 数据包与许可'));
    expect(markdown.indexOf(citationHeading)).toBeLessThan(markdown.indexOf('## 必须显示的署名'));
  });

  it('renders object-form osm SOURCES.json with wall files and ODbL notice', () => {
    const root = makeRoot();
    const osmDir = join(root, 'public', 'data', 'osm');
    mkdirSync(osmDir, { recursive: true });

    writeFileSync(
      join(osmDir, 'SOURCES.json'),
      JSON.stringify({
        package: 'osm',
        license: 'ODbL-1.0',
        sources: [
          { id: 'osm', license: 'ODbL-1.0' },
          { id: 'greatwallarchive', license: 'CC-BY-4.0' },
        ],
        walls: {
          file: 'public/data/osm/walls-jin-jiehao.geojson',
          map: 'public/data/osm/wall_osm_map.csv',
        },
      }),
      'utf8',
    );

    const markdown = renderAttribution(collectSources(root));
    const osmStart = markdown.indexOf('## `osm`');
    const osmEnd = markdown.indexOf('## `econ-sa`');
    const osmSection = markdown.slice(osmStart, osmEnd);
    expect(osmSection).not.toContain('（尚无数据）');
    expect(osmSection).toContain('walls-jin-jiehao.geojson');
    expect(osmSection).toContain('wall_osm_map.csv');
    expect(osmSection).toContain('greatwallarchive');
    expect(osmSection).toContain('© OpenStreetMap contributors');
  });
});
