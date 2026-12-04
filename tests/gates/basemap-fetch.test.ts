import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DDBC_FROZEN_DIR, DDBC_SHA256 } from '../../scripts/fetch/ddbc-time';
import {
  GB_ARCHIVE_DIR,
  GB_COMMIT,
  GB_FILES,
  GB_FROZEN_DIR,
  runGeoBoundariesFetch,
  verifyGeoBoundariesArchive,
} from '../../scripts/fetch/geoboundaries';
import { NE_COMMIT, NE_FILES, NE_FROZEN_DIR, NE_VERSION } from '../../scripts/fetch/naturalearth';
import { ROOT_DIR } from '../../scripts/lib/io';
import { downloadPinned, sha256Hex, type PinnedFile } from '../../scripts/lib/pinned-download';

const workRoots: string[] = [];

function makeTempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'basemap-fetch-'));
  workRoots.push(root);
  return root;
}

function responseFrom(bytes: Uint8Array, status = 200): Response {
  return new Response(bytes as BodyInit, { status });
}

function pin(file: string, payload: Uint8Array): PinnedFile {
  return {
    file,
    url: `https://example.test/${file}`,
    sha256: sha256Hex(payload),
    bytes: payload.byteLength,
  };
}

function copyArchive(root: string): void {
  const destination = join(root, GB_ARCHIVE_DIR);
  mkdirSync(dirname(destination), { recursive: true });
  cpSync(join(ROOT_DIR, GB_ARCHIVE_DIR), destination, { recursive: true });
}

afterEach(() => {
  for (const root of workRoots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe('basemap fetchers', () => {
  it('@m1 downloadPinned writes verified bytes and records MANIFEST', async () => {
    const root = makeTempRoot();
    const payload = new TextEncoder().encode('hello basemap\n');
    const files = [pin('hello.txt', payload)];
    let calls = 0;
    const fetchImpl = async (): Promise<Response> => {
      calls += 1;
      return responseFrom(payload);
    };

    const result = await downloadPinned(
      files,
      'data-raw/test',
      { name: 'test', version: '1' },
      { rootDir: root, fetchImpl, log: () => {} },
    );

    expect(calls).toBe(1);
    expect(readFileSync(join(root, 'data-raw/test/hello.txt'))).toEqual(Buffer.from(payload));
    expect(result).toEqual([
      { file: 'hello.txt', sha256: files[0]?.sha256, path: 'test/hello.txt', skipped: false },
    ]);

    const manifest = JSON.parse(readFileSync(join(root, 'data-raw/MANIFEST.json'), 'utf8')) as {
      entries: Record<string, unknown>[];
    };
    expect(manifest.entries).toHaveLength(1);
    expect(manifest.entries[0]).toMatchObject({
      name: 'test',
      version: '1',
      file: 'hello.txt',
      url: files[0]?.url,
      sha256: files[0]?.sha256,
      bytes: payload.byteLength,
      path: 'test/hello.txt',
    });
    expect(typeof manifest.entries[0]?.fetchedAt).toBe('string');
  });

  it('@m1 downloadPinned skips a matching file without fetching again', async () => {
    const root = makeTempRoot();
    const payload = new TextEncoder().encode('cached bytes');
    const files = [pin('cached.bin', payload)];
    let calls = 0;
    const fetchImpl = async (): Promise<Response> => {
      calls += 1;
      return responseFrom(payload);
    };

    const first = await downloadPinned(
      files,
      'data-raw/test',
      { name: 'test', version: '1' },
      { rootDir: root, fetchImpl, log: () => {} },
    );
    expect(first[0]?.skipped).toBe(false);

    const second = await downloadPinned(
      files,
      'data-raw/test',
      { name: 'test', version: '1' },
      { rootDir: root, fetchImpl, log: () => {} },
    );
    expect(second[0]?.skipped).toBe(true);
    expect(calls).toBe(1);
  });

  it('@m1 downloadPinned rejects wrong bytes and leaves no target or .part file', async () => {
    const root = makeTempRoot();
    const files = [pin('bad.bin', new TextEncoder().encode('expected bytes'))];
    const fetchImpl = async (): Promise<Response> =>
      responseFrom(new TextEncoder().encode('wrong bytes'));

    await expect(
      downloadPinned(
        files,
        'data-raw/test',
        { name: 'test', version: '1' },
        { rootDir: root, fetchImpl, log: () => {} },
      ),
    ).rejects.toThrow(/sha256/);

    const target = join(root, 'data-raw/test/bad.bin');
    expect(existsSync(target)).toBe(false);
    expect(existsSync(`${target}.part`)).toBe(false);
  });

  it('@m1 downloadPinned reports the URL and HTTP status for a 404', async () => {
    const root = makeTempRoot();
    const files = [pin('missing.bin', new TextEncoder().encode('x'))];
    const fetchImpl = async (): Promise<Response> => new Response('not found', { status: 404 });

    await expect(
      downloadPinned(
        files,
        'data-raw/test',
        { name: 'test', version: '1' },
        { rootDir: root, fetchImpl, log: () => {} },
      ),
    ).rejects.toThrow(/404/);
  });

  it('@m1 downloadPinned preserves unrelated manifest entries and top-level keys', async () => {
    const root = makeTempRoot();
    const manifestPath = join(root, 'data-raw/MANIFEST.json');
    mkdirSync(dirname(manifestPath), { recursive: true });
    const wikisourceEntry = {
      name: 'wikisource',
      url: 'https://example.test/wikisource',
      sha256: 'a'.repeat(64),
      path: 'wikisource/a.txt',
    };
    writeFileSync(
      manifestPath,
      `${JSON.stringify({ version: 1, entries: [wikisourceEntry] }, null, 2)}\n`,
      'utf8',
    );

    const payload = new TextEncoder().encode('new bytes');
    const fetchImpl = async (): Promise<Response> => responseFrom(payload);
    await downloadPinned(
      [pin('new.bin', payload)],
      'data-raw/test',
      { name: 'test', version: '1' },
      { rootDir: root, fetchImpl, log: () => {} },
    );

    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
      version?: unknown;
      entries: Record<string, unknown>[];
    };
    expect(manifest.version).toBe(1);
    expect(manifest.entries).toHaveLength(2);
    expect(manifest.entries.find((entry) => entry.name === 'wikisource')).toEqual(wikisourceEntry);
  });

  it('@m1 pins Natural Earth 5.1.1 commit, URLs and layers', () => {
    expect(NE_VERSION).toBe('5.1.1');
    expect(NE_COMMIT).toMatch(/^[0-9a-f]{40}$/);

    const prefix = `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${NE_COMMIT}/geojson/`;
    for (const file of NE_FILES) {
      expect(file.url.startsWith(prefix), file.file).toBe(true);
      expect(file.url.endsWith(file.file), file.file).toBe(true);
      expect(file.sha256, file.file).toMatch(/^[0-9a-f]{64}$/);
    }

    expect(NE_FILES.map((file) => file.layer).sort()).toEqual(
      [
        'coastline',
        'lakes',
        'rivers',
        'admin_0_countries_chn',
        'boundary_lines_maritime_indicator_chn',
        'admin_1_states_provinces',
        'minor_islands',
      ].sort(),
    );
    expect(NE_FILES).toHaveLength(7);
  });

  it('@m1 pins ne_10m_minor_islands by sha256, bytes and git blob sha', () => {
    const minor = NE_FILES.find((file) => file.file === 'ne_10m_minor_islands.geojson');
    expect(minor).toBeDefined();
    expect(minor?.layer).toBe('minor_islands');
    expect(minor?.url).toBe(
      `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${NE_COMMIT}/geojson/ne_10m_minor_islands.geojson`,
    );
    expect(minor?.sha256).toBe('8c933ca7a4760256bdc46408355706e39764b0fa01c160c28888b90b4faec29f');
    expect(minor?.bytes).toBe(1320514);
    expect(minor?.gitBlobSha).toBe('0b0f8adeb4fba6f5fd94b1e0881f48b363de2c3e');
  });

  it('@m1 pins geoBoundaries to the 9469f09 commit and media URLs', () => {
    expect(GB_COMMIT).toBe('9469f09592ced973a3448cf66b6100b741b64c0d');

    const prefix =
      'https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/9469f09592ced973a3448cf66b6100b741b64c0d/releaseData/gbOpen/CHN/ADM2/';
    for (const file of GB_FILES) {
      expect(file.url.startsWith(prefix), file.file).toBe(true);
      expect(file.url, file.file).not.toContain('v6.0.0');
      expect(file.url, file.file).not.toContain('raw.githubusercontent.com');
      expect(file.sha256, file.file).toMatch(/^[0-9a-f]{64}$/);
    }

    const names = GB_FILES.map((file) => file.file);
    expect(names).toContain('geoBoundaries-CHN-ADM2.geojson');
    expect(names).toContain('geoBoundaries-CHN-ADM2-metaData.json');
    expect(names).toContain('geoBoundaries-CHN-ADM2-metaData.txt');
    expect(names).toContain('CITATION-AND-USE-geoBoundaries.txt');
  });

  it('@m1 verifies the committed geoBoundaries archive', async () => {
    expect(await verifyGeoBoundariesArchive(ROOT_DIR)).toEqual([]);
  });

  it('@m1 detects tampered archived metadata', async () => {
    const root = makeTempRoot();
    copyArchive(root);
    appendFileSync(join(root, GB_ARCHIVE_DIR, 'geoBoundaries-CHN-ADM2-metaData.txt'), '\n');

    const problems = await verifyGeoBoundariesArchive(root);
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.join('\n')).toContain('geoBoundaries-CHN-ADM2-metaData.txt');
  });

  it('@m1 detects an extra unlisted archive file', async () => {
    const root = makeTempRoot();
    copyArchive(root);
    writeFileSync(join(root, GB_ARCHIVE_DIR, 'unlisted.txt'), 'extra', 'utf8');

    expect((await verifyGeoBoundariesArchive(root)).length).toBeGreaterThan(0);
  });

  it('@m1 rejects geoBoundaries downloads whose bytes do not match the pins', async () => {
    const root = makeTempRoot();
    copyArchive(root);
    const archived = new Set([
      'geoBoundaries-CHN-ADM2-metaData.json',
      'geoBoundaries-CHN-ADM2-metaData.txt',
      'CITATION-AND-USE-geoBoundaries.txt',
    ]);
    const fetchImpl = async (url: string): Promise<Response> => {
      const name = new URL(url).pathname.split('/').pop() ?? '';
      if (archived.has(name)) {
        return responseFrom(readFileSync(join(root, GB_ARCHIVE_DIR, name)));
      }
      return responseFrom(new TextEncoder().encode('{"type":"not the pinned geojson"}'));
    };

    await expect(
      runGeoBoundariesFetch({ rootDir: root, fetchImpl, log: () => {} }),
    ).rejects.toThrow(/sha256/);
  });

  it('@m1 downloadPinned copies a matching seed without HTTP', async () => {
    const root = makeTempRoot();
    const payload = new TextEncoder().encode('seeded basemap\n');
    const files = [pin('seeded.bin', payload)];
    const seedDir = join(root, 'seeds');
    mkdirSync(seedDir, { recursive: true });
    writeFileSync(join(seedDir, 'seeded.bin'), payload);
    let calls = 0;
    const fetchImpl = async (): Promise<Response> => {
      calls += 1;
      throw new Error('seed should not fetch');
    };
    const result = await downloadPinned(
      files,
      'data-raw/test',
      { name: 'test', version: '1' },
      { rootDir: root, fetchImpl, seedDirs: [seedDir], log: () => {} },
    );
    expect(calls).toBe(0);
    expect(result[0]?.skipped).toBe(true);
    expect(readFileSync(join(root, 'data-raw/test/seeded.bin'))).toEqual(Buffer.from(payload));
  });

  it('@m1 downloadPinned rejects a seed whose sha256 differs without fetching', async () => {
    const root = makeTempRoot();
    const files = [pin('bad-seed.bin', new TextEncoder().encode('expected'))];
    const seedDir = join(root, 'seeds');
    mkdirSync(seedDir, { recursive: true });
    writeFileSync(join(seedDir, 'bad-seed.bin'), 'wrong-seed');
    let calls = 0;
    const fetchImpl = async (): Promise<Response> => {
      calls += 1;
      throw new Error('bad seed should not fetch');
    };
    await expect(
      downloadPinned(
        files,
        'data-raw/test',
        { name: 'test', version: '1' },
        { rootDir: root, fetchImpl, seedDirs: [seedDir], log: () => {} },
      ),
    ).rejects.toThrow(/种子 sha256 不符/);
    expect(calls).toBe(0);
  });

  it('@m1 Natural Earth / geoBoundaries / DDBC frozen seeds match their pins', () => {
    for (const file of NE_FILES) {
      const path = join(ROOT_DIR, NE_FROZEN_DIR, file.file);
      const bytes = readFileSync(path);
      expect(sha256Hex(bytes), file.file).toBe(file.sha256);
      expect(bytes.byteLength, file.file).toBe(file.bytes);
    }
    for (const file of GB_FILES) {
      const path = join(ROOT_DIR, GB_FROZEN_DIR, file.file);
      const bytes = readFileSync(path);
      expect(sha256Hex(bytes), file.file).toBe(file.sha256);
      expect(bytes.byteLength, file.file).toBe(file.bytes);
    }
    const ddbc = readFileSync(join(ROOT_DIR, DDBC_FROZEN_DIR, 'authority_time_chinese.sql'));
    expect(sha256Hex(ddbc)).toBe(DDBC_SHA256);
  });

  it('@m1 pages.yml caches CHGIS separately from redistributable data-raw', () => {
    const text = readFileSync(join(ROOT_DIR, '.github/workflows/pages.yml'), 'utf8');
    expect(text).toContain('Cache data-raw (non-CHGIS)');
    expect(text).toContain('Cache CHGIS');
    expect(text).toContain('data-src/regimes/territory/upstream/chgis-v6/ARCHIVE.json');
    expect(text).toContain('data-src/fetch-frozen/**');
  });

  it('@m1 ci.yml data-raw caches match pages.yml non-CHGIS / CHGIS split', () => {
    const ci = readFileSync(join(ROOT_DIR, '.github/workflows/ci.yml'), 'utf8');
    const pages = readFileSync(join(ROOT_DIR, '.github/workflows/pages.yml'), 'utf8');

    expect(ci).toContain('Cache data-raw (non-CHGIS)');
    expect(ci).toContain('Cache CHGIS');
    expect(ci).toContain(
      "key: data-raw-misc-${{ hashFiles('scripts/fetch/**', 'data-src/wikisource-books.yaml', 'data-src/fetch-frozen/**', 'data-src/wikisource-frozen/**') }}",
    );
    expect(ci).toContain(
      "key: data-raw-chgis-${{ hashFiles('data-src/regimes/territory/upstream/chgis-v6/ARCHIVE.json') }}",
    );
    expect(ci).toContain('data-raw/wikisource');
    expect(ci).toContain('data-raw/ddbc');
    expect(ci).toContain('data-raw/naturalearth');
    expect(ci).toContain('data-raw/geoboundaries');
    expect(ci).toContain('data-raw/chgis-v6');
    // Must not keep the pre-TR-134 monolithic data-raw cache key.
    expect(ci).not.toMatch(
      /key:\s*data-raw-\$\{\{ hashFiles\('scripts\/fetch\/\*\*', 'data-src\/wikisource-books\.yaml'\) \}\}/,
    );

    const miscKey =
      "data-raw-misc-${{ hashFiles('scripts/fetch/**', 'data-src/wikisource-books.yaml', 'data-src/fetch-frozen/**', 'data-src/wikisource-frozen/**') }}";
    const chgisKey =
      "data-raw-chgis-${{ hashFiles('data-src/regimes/territory/upstream/chgis-v6/ARCHIVE.json') }}";
    expect(pages).toContain(miscKey);
    expect(pages).toContain(chgisKey);
    expect(ci).toContain(miscKey);
    expect(ci).toContain(chgisKey);

    // Wikisource-only cache steps also hash the frozen seed tree.
    expect(ci).toContain(
      "key: wikisource-${{ hashFiles('data-src/wikisource-books.yaml', 'scripts/fetch/**', 'data-src/wikisource-frozen/**') }}",
    );
  });
});
