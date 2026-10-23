import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { collectSources, renderAttribution } from '../../scripts/build/attribution';
import { styleLintFilePaths } from '../../scripts/validate/style-lint';
import { UPSTREAM_ARCHIVE_DIR, contentFilePaths, isArchivePath } from '../../scripts/lib/io';
import { BASEMAP_SOURCE_IDS, datasetAttribution, mapAttribution } from '../../src/lib/attribution';
import { GEOBOUNDARIES_ATTRIBUTION } from '../../scripts/lib/basemap';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

// DATA §13 L10: single line, verbatim, wherever geoBoundaries data is shown.
const GB_CREDIT = GEOBOUNDARIES_ATTRIBUTION;

const temporaryRoots: string[] = [];
afterEach(() => {
  for (const root of temporaryRoots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('geoBoundaries / Natural Earth attribution (DATA §13 L10)', () => {
  it('@m1 the licence registry carries the geoBoundaries attribution line', () => {
    expect(datasetAttribution('geoboundaries-chn-adm2')).toEqual([GB_CREDIT]);
    expect(datasetAttribution('naturalearth').join('')).toMatch(/Natural Earth/);
  });

  it('@m1 the map attribution for the basemap sources shows the single line and Natural Earth', () => {
    const lines = mapAttribution(BASEMAP_SOURCE_IDS);
    expect(lines).toContain(GB_CREDIT);
    expect(lines.some((line) => line.includes('Natural Earth'))).toBe(true);
    // de-duplicated, unknown ids ignored
    expect(mapAttribution(['geoboundaries-chn-adm2', 'geoboundaries-chn-adm2', 'nope'])).toEqual([
      GB_CREDIT,
    ]);
  });

  it('@m1 the attribution generator lists the single line, also per package that uses geoBoundaries', () => {
    const root = mkdtempSync(join(tmpdir(), 'chm-basemap-attribution-'));
    temporaryRoots.push(root);
    const core = join(root, 'public', 'data', 'core');
    mkdirSync(core, { recursive: true });
    writeFileSync(
      join(core, 'SOURCES.json'),
      JSON.stringify([
        {
          file: 'basemap.pmtiles',
          sources: [{ id: 'geoboundaries-chn-adm2', license: 'PDDL-1.0' }],
        },
      ]),
    );
    const markdown = renderAttribution(collectSources(root));
    const coreSection = markdown.slice(markdown.indexOf('## `core`'));
    expect(coreSection).toContain(GB_CREDIT);

    const empty = mkdtempSync(join(tmpdir(), 'chm-basemap-attribution-'));
    temporaryRoots.push(empty);
    const required = renderAttribution(collectSources(empty));
    expect(required).toContain('Required attribution');
    expect(required).toContain(GB_CREDIT);
  });

  it('@m1 README, docs/DATA_LICENSES.md and public/data/ATTRIBUTION.md show the single attribution line', () => {
    for (const file of ['README.md', 'docs/DATA_LICENSES.md', 'public/data/ATTRIBUTION.md']) {
      const text = readFileSync(join(repo, file), 'utf8');
      expect(text, file).toContain(GB_CREDIT);
    }
  });

  it('@m1 GEOBOUNDARIES_ATTRIBUTION equals datasetAttribution geoboundaries-chn-adm2 first line', () => {
    expect(GEOBOUNDARIES_ATTRIBUTION).toBe(datasetAttribution('geoboundaries-chn-adm2')[0]);
  });
});

describe('upstream licence-evidence archive is excluded from every lint/format/scan', () => {
  const archiveRoot = join(repo, UPSTREAM_ARCHIVE_DIR);
  const archived = readdirSync(archiveRoot, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));

  it('@m1 the archive holds ARCHIVE.json, metadata, CITATION and the API snapshot', () => {
    const names = archived.map((file) => file.slice(file.lastIndexOf('/') + 1));
    expect(names).toEqual(
      expect.arrayContaining([
        'ARCHIVE.json',
        'api-gbOpen-CHN-ADM2.json',
        'geoBoundaries-CHN-ADM2-metaData.json',
        'geoBoundaries-CHN-ADM2-metaData.txt',
        'CITATION-AND-USE-geoBoundaries.txt',
      ]),
    );
  });

  it('@m1 prettier and eslint ignore the archive', async () => {
    const prettier = await import('prettier');
    const { ESLint } = await import('eslint');
    const eslint = new ESLint({ cwd: repo });
    for (const file of archived) {
      const info = await prettier.getFileInfo(file, {
        ignorePath: [join(repo, '.prettierignore')],
      });
      expect(info.ignored, file).toBe(true);
    }
    expect(await eslint.isPathIgnored(join(archiveRoot, 'probe.js'))).toBe(true);
  });

  it('@m1 style-lint and content scanners never list archive files', () => {
    const scanned = [...styleLintFilePaths(repo), ...contentFilePaths(repo)];
    expect(scanned.length).toBeGreaterThan(0);
    expect(scanned.filter((file) => isArchivePath(file, repo))).toEqual([]);
    for (const file of archived) expect(isArchivePath(file, repo), file).toBe(true);
  });

  it('@m1 git stores the archive byte-for-byte (no EOL normalization)', () => {
    const attributes = readFileSync(join(repo, '.gitattributes'), 'utf8');
    expect(attributes).toMatch(/^data-src\/basemap\/upstream\/\*\* -text$/m);
  });
});
