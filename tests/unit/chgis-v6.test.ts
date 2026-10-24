import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  CHGIS_ARCHIVE_PATH,
  CHGIS_DOI,
  CHGIS_OUT_DIR,
  CHGIS_UNPACKED_DIR,
  CHGIS_URL,
  CHGIS_ZIP_NAME,
  loadDatasetPin,
  runChgisFetch,
} from '../../scripts/fetch/chgis-v6';
import { runDatasetPinSha, writeDatasetArchive } from '../../scripts/tools/pin-dataset-sha';
import { sha256Hex } from '../../scripts/lib/pinned-download';

const workRoots: string[] = [];

afterEach(() => {
  for (const root of workRoots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

function makeTempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'chgis-v6-'));
  workRoots.push(root);
  return root;
}

const ZIP_PAYLOAD = Buffer.from(`CHGIS fixture zip for tests<${Date.now()}>\n`);

const pinOfPayload = (): { sha256: string; bytes: number } => ({
  sha256: sha256Hex(ZIP_PAYLOAD),
  bytes: ZIP_PAYLOAD.byteLength,
});

async function seedArchive(
  root: string,
  pin: { sha256: string; bytes: number } = pinOfPayload(),
): Promise<void> {
  await writeDatasetArchive(root, pin, { now: () => new Date('2026-10-24T00:00:00.000Z') });
}

function writeArchiveText(root: string, text: string): void {
  const path = join(root, CHGIS_ARCHIVE_PATH);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

function writeCache(root: string): string {
  const cacheDir = join(root, 'cache');
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(join(cacheDir, CHGIS_ZIP_NAME), ZIP_PAYLOAD);
  return cacheDir;
}

async function mockFetch(bytes: Buffer): Promise<Response> {
  return new Response(new Uint8Array(bytes) as unknown as BodyInit, { status: 200 });
}

const noopUnzip = async (): Promise<void> => {};

// 公开测试向量（RFC 6234 / NIST）：sha256("abc")，用于证明 pin helper 按字节计算。
const SHA256_OF_ABC = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';

describe('chgis v6 fetch & pin', () => {
  it('pin helper computes the known sha256 of a tiny fixture buffer', () => {
    expect(sha256Hex(new TextEncoder().encode('abc'))).toBe(SHA256_OF_ABC);
  });

  it('pin from a small cache file writes ARCHIVE.json with computed sha256/bytes', async () => {
    const root = makeTempRoot();
    const cacheDir = writeCache(root);

    await runDatasetPinSha(['--datasets'], {
      rootDir: root,
      cacheDirs: [cacheDir],
      log: () => {},
      now: () => new Date('2026-10-24T12:00:00.000Z'),
    });

    const archive = JSON.parse(readFileSync(join(root, CHGIS_ARCHIVE_PATH), 'utf8')) as Record<
      string,
      unknown
    >;
    expect(archive).toMatchObject({
      dataset: 'chgis-v6',
      url: CHGIS_URL,
      doi: CHGIS_DOI,
      file: CHGIS_ZIP_NAME,
      sha256: pinOfPayload().sha256,
      bytes: pinOfPayload().bytes,
      retrievedAt: '2026-10-24T12:00:00.000Z',
    });
    expect(loadDatasetPin(root)).toEqual(pinOfPayload());
  });

  it('pin is idempotent and preserves retrievedAt when the bytes do not change', async () => {
    const root = makeTempRoot();
    const cacheDir = writeCache(root);

    await runDatasetPinSha(['--datasets'], {
      rootDir: root,
      cacheDirs: [cacheDir],
      log: () => {},
      now: () => new Date('2026-10-24T12:00:00.000Z'),
    });
    await runDatasetPinSha(['--datasets'], {
      rootDir: root,
      cacheDirs: [cacheDir],
      log: () => {},
      now: () => new Date('2027-01-01T00:00:00.000Z'),
    });

    const archive = JSON.parse(readFileSync(join(root, CHGIS_ARCHIVE_PATH), 'utf8')) as {
      retrievedAt: string;
    };
    expect(archive.retrievedAt).toBe('2026-10-24T12:00:00.000Z');
  });

  it('loadDatasetPin rejects a missing ARCHIVE.json', () => {
    const root = makeTempRoot();
    expect(() => loadDatasetPin(root)).toThrow(/data:pin-sha -- --fresh --datasets/);
  });

  it('loadDatasetPin rejects a malformed sha', () => {
    const root = makeTempRoot();
    writeArchiveText(root, JSON.stringify({ sha256: 'deadbeef', bytes: 8 }));
    expect(() => loadDatasetPin(root)).toThrow(/data:pin-sha -- --fresh --datasets/);
  });

  it('fetch prefers a sha-matched local cache and never fetches the URL', async () => {
    const root = makeTempRoot();
    const pin = pinOfPayload();
    await seedArchive(root, pin);
    const cacheDir = writeCache(root);
    let networkCalls = 0;
    const unzipCalls: string[][] = [];

    const result = await runChgisFetch({
      rootDir: root,
      cacheDirs: [cacheDir],
      log: () => {},
      fetchImpl: async () => {
        networkCalls += 1;
        return mockFetch(Buffer.from('wrong bytes'));
      },
      unzipImpl: async (zipPath: string, unpackedDir: string) => {
        unzipCalls.push([zipPath, unpackedDir]);
      },
    });

    expect(networkCalls).toBe(0);
    expect(result.source).toBe('cache');
    expect(result.skipped).toBe(false);
    expect(result.sha256).toBe(pin.sha256);
    expect(readFileSync(join(root, CHGIS_OUT_DIR, CHGIS_ZIP_NAME))).toEqual(ZIP_PAYLOAD);

    const manifest = JSON.parse(readFileSync(join(root, 'data-raw/MANIFEST.json'), 'utf8')) as {
      entries: Record<string, unknown>[];
    };
    expect(manifest.entries).toHaveLength(1);
    expect(manifest.entries[0]).toMatchObject({
      name: 'chgis-v6',
      persistentId: 'doi:10.7910/DVN/I0Q7SM',
      file: CHGIS_ZIP_NAME,
      sha256: pin.sha256,
      bytes: pin.bytes,
    });
    expect(unzipCalls).toEqual([
      [join(root, CHGIS_OUT_DIR, CHGIS_ZIP_NAME), join(root, CHGIS_UNPACKED_DIR)],
    ]);
  });

  it('fetch downloads from the Dataverse URL when no cache matches', async () => {
    const root = makeTempRoot();
    const pin = pinOfPayload();
    await seedArchive(root, pin);
    const cacheDir = join(root, 'cache');
    mkdirSync(cacheDir, { recursive: true });
    writeFileSync(join(cacheDir, CHGIS_ZIP_NAME), new Uint8Array(3));
    let networkCalls = 0;

    const result = await runChgisFetch({
      rootDir: root,
      cacheDirs: [cacheDir],
      log: () => {},
      fetchImpl: () => {
        networkCalls += 1;
        return mockFetch(ZIP_PAYLOAD);
      },
      unzipImpl: noopUnzip,
    });

    expect(networkCalls).toBe(1);
    expect(result.source).toBe('network');
    expect(readFileSync(join(root, CHGIS_OUT_DIR, CHGIS_ZIP_NAME))).toEqual(ZIP_PAYLOAD);
  });

  it('wrong pinned sha in ARCHIVE.json makes fetch fail loudly', async () => {
    const root = makeTempRoot();
    const wrong = { sha256: sha256Hex(new Uint8Array(4)), bytes: ZIP_PAYLOAD.byteLength };
    await seedArchive(root, wrong);
    const cacheDir = writeCache(root);

    await expect(
      runChgisFetch({
        rootDir: root,
        cacheDirs: [cacheDir],
        log: () => {},
        // 网络兜底同样送错字节：缓存 sha 不符被略过，最终校验仍必须拒绝。
        fetchImpl: () => mockFetch(ZIP_PAYLOAD),
        unzipImpl: noopUnzip,
      }),
    ).rejects.toThrow(/sha256|校验失败/);

    expect(existsSync(join(root, CHGIS_OUT_DIR, CHGIS_ZIP_NAME))).toBe(false);
    expect(existsSync(join(root, CHGIS_OUT_DIR, `${CHGIS_ZIP_NAME}.part`))).toBe(false);
  });

  it('fetch fails before touching the network when ARCHIVE.json is missing', async () => {
    const root = makeTempRoot();
    let networkCalls = 0;

    await expect(
      runChgisFetch({
        rootDir: root,
        cacheDirs: [join(root, 'cache')],
        log: () => {},
        fetchImpl: () => {
          networkCalls += 1;
          return mockFetch(ZIP_PAYLOAD);
        },
        unzipImpl: noopUnzip,
      }),
    ).rejects.toThrow(/ARCHIVE\.json|data:pin-sha/);

    expect(networkCalls).toBe(0);
    expect(existsSync(join(root, CHGIS_OUT_DIR))).toBe(false);
  });
});
