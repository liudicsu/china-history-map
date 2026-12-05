import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CHGIS_FROZEN_DIR, readChgisPin, runChgisFetch } from '../../scripts/fetch/chgis-v6';
import { ROOT_DIR } from '../../scripts/lib/io';
import { sha256Hex } from '../../scripts/lib/pinned-download';
import {
  CHGIS_FILE,
  CHGIS_OUT_DIR,
  chgisArchivePath,
  runChgisPin,
} from '../../scripts/tools/pin-dataset-sha';

const SHA256_OF_ABC = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
const ZIP_PAYLOAD = new TextEncoder().encode('tiny-chgis-fixture-zip-bytes');
const ZIP_SHA = sha256Hex(ZIP_PAYLOAD);

const workRoots: string[] = [];

afterEach(() => {
  while (workRoots.length > 0) {
    const root = workRoots.pop();
    if (root) rmSync(root, { recursive: true, force: true });
  }
});

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'chgis-v6-'));
  workRoots.push(root);
  return root;
}

function writeArchive(
  root: string,
  overrides: Partial<{ sha256: string; bytes: number; retrievedAt: string }> = {},
): void {
  const archive = {
    dataset: 'chgis-v6',
    url: 'https://dataverse.harvard.edu/api/access/datafile/2966510',
    doi: '10.7910/DVN/I0Q7SM',
    file: CHGIS_FILE,
    sha256: overrides.sha256 ?? ZIP_SHA,
    bytes: overrides.bytes ?? ZIP_PAYLOAD.byteLength,
    retrievedAt: overrides.retrievedAt ?? '2026-10-24T12:00:00.000Z',
    note: 'test fixture',
  };
  const path = chgisArchivePath(root);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(archive, null, 2)}\n`);
}

describe('chgis v6 fetch & pin (main/#23 API)', () => {
  it('pin helper computes the known sha256 of a tiny fixture buffer', () => {
    expect(sha256Hex(new TextEncoder().encode('abc'))).toBe(SHA256_OF_ABC);
  });

  it('runChgisPin hashes a local zip and writes ARCHIVE.json', async () => {
    const root = tempRoot();
    const zipPath = join(root, CHGIS_OUT_DIR, CHGIS_FILE);
    mkdirSync(dirname(zipPath), { recursive: true });
    writeFileSync(zipPath, ZIP_PAYLOAD);

    const archive = await runChgisPin(root);
    expect(archive).toMatchObject({
      dataset: 'chgis-v6',
      file: CHGIS_FILE,
      sha256: ZIP_SHA,
      bytes: ZIP_PAYLOAD.byteLength,
    });
    const onDisk = JSON.parse(readFileSync(chgisArchivePath(root), 'utf8')) as {
      sha256: string;
      bytes: number;
    };
    expect(onDisk.sha256).toBe(ZIP_SHA);
    expect(onDisk.bytes).toBe(ZIP_PAYLOAD.byteLength);
  });

  it('runChgisPin is idempotent and preserves retrievedAt when bytes do not change', async () => {
    const root = tempRoot();
    const zipPath = join(root, CHGIS_OUT_DIR, CHGIS_FILE);
    mkdirSync(dirname(zipPath), { recursive: true });
    writeFileSync(zipPath, ZIP_PAYLOAD);
    writeArchive(root, { retrievedAt: '2026-10-24T12:00:00.000Z' });

    const again = await runChgisPin(root);
    expect(again.retrievedAt).toBe('2026-10-24T12:00:00.000Z');
    expect(again.sha256).toBe(ZIP_SHA);
  });

  it('readChgisPin rejects a missing ARCHIVE.json', async () => {
    const root = tempRoot();
    await expect(readChgisPin(root)).rejects.toThrow(/data:pin-sha -- --fresh/);
  });

  it('readChgisPin rejects a malformed sha', async () => {
    const root = tempRoot();
    writeArchive(root, { sha256: 'not-a-sha' });
    await expect(readChgisPin(root)).rejects.toThrow(/sha256/);
  });

  it('runChgisFetch fails before network when ARCHIVE.json is missing', async () => {
    const root = tempRoot();
    await expect(runChgisFetch({ rootDir: root })).rejects.toThrow(/data:pin-sha -- --fresh/);
  });

  it('runChgisFetch fails when pinned sha does not match local zip bytes', async () => {
    const root = tempRoot();
    writeArchive(root, {
      sha256: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      bytes: ZIP_PAYLOAD.byteLength,
    });
    const zipPath = join(root, CHGIS_OUT_DIR, CHGIS_FILE);
    mkdirSync(dirname(zipPath), { recursive: true });
    writeFileSync(zipPath, ZIP_PAYLOAD);

    await expect(runChgisFetch({ rootDir: root })).rejects.toThrow();
  });

  it('gitignore hard-blocks data-src/fetch-frozen/chgis-v6/ and nothing under it is tracked', () => {
    const lines = readFileSync(join(ROOT_DIR, '.gitignore'), 'utf8').split(/\r?\n/);
    expect(lines).toContain('data-src/fetch-frozen/chgis-v6/');
    expect(CHGIS_FROZEN_DIR).toBe('data-src/fetch-frozen/chgis-v6');
    const listed = spawnSync('git', ['ls-files', '-z', '--', 'data-src/fetch-frozen/chgis-v6'], {
      cwd: ROOT_DIR,
      encoding: 'utf8',
    });
    expect(listed.status).toBe(0);
    expect(listed.stdout).toBe('');
    const ignoredZip = spawnSync(
      'git',
      ['check-ignore', '-v', '--', 'data-src/fetch-frozen/chgis-v6/v6_time_pref_pgn_utf_wgs84.zip'],
      { cwd: ROOT_DIR, encoding: 'utf8' },
    );
    expect(ignoredZip.status).toBe(0);
    expect(ignoredZip.stdout).toMatch(/\.gitignore:.*data-src\/fetch-frozen\/chgis-v6\//);
  });

  it('runChgisFetch copies a matching private fetch-frozen seed before HTTP', async () => {
    const root = tempRoot();
    const staging = mkdtempSync(join(tmpdir(), 'chgis-seed-zip-'));
    workRoots.push(staging);
    const zipPath = join(staging, CHGIS_FILE);
    // No `zip` CLI on this image; Python zipfile + system `unzip` (used by unpackShapefile).
    const made = spawnSync(
      'python3',
      [
        '-c',
        'import zipfile,sys; z=zipfile.ZipFile(sys.argv[1],"w"); z.writestr(sys.argv[2],sys.argv[3]); z.close()',
        zipPath,
        'v6_time_pref_pgn_utf_wgs84.shp',
        'fixture-shp',
      ],
      { encoding: 'utf8' },
    );
    expect(made.status).toBe(0);
    const zipBytes = readFileSync(zipPath);
    const zipSha = sha256Hex(zipBytes);
    writeArchive(root, { sha256: zipSha, bytes: zipBytes.byteLength });
    const seedDir = join(root, CHGIS_FROZEN_DIR);
    mkdirSync(seedDir, { recursive: true });
    writeFileSync(join(seedDir, CHGIS_FILE), zipBytes);

    let calls = 0;
    await runChgisFetch({
      rootDir: root,
      fetchImpl: async () => {
        calls += 1;
        throw new Error('private seed should not hit Dataverse HTTP');
      },
      log: () => {},
    });
    expect(calls).toBe(0);
    expect(sha256Hex(readFileSync(join(root, CHGIS_OUT_DIR, CHGIS_FILE)))).toBe(zipSha);
  });

  it('runChgisFetch rejects a mismatched private seed without HTTP', async () => {
    const root = tempRoot();
    writeArchive(root);
    const seedDir = join(root, CHGIS_FROZEN_DIR);
    mkdirSync(seedDir, { recursive: true });
    writeFileSync(join(seedDir, CHGIS_FILE), 'wrong-private-seed');
    let calls = 0;
    await expect(
      runChgisFetch({
        rootDir: root,
        fetchImpl: async () => {
          calls += 1;
          throw new Error('mismatched seed should not fetch');
        },
        log: () => {},
      }),
    ).rejects.toThrow(/种子 sha256 不符/);
    expect(calls).toBe(0);
  });
});
