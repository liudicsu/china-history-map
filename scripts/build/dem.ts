/**
 * TR-172 / TASKS 4.1：从 Mapterhorn planet.pmtiles 截取同源 DEM 兜底包。
 *
 * - dem-cn-z7.pmtiles：73–135°E、3–54°N，z0–7
 * - dem-mvp-z10.pmtiles：MVP 关隘（剑门/潼关/居庸）与 S11 走廊 15 km 缓冲，z8–10
 *
 * URL 以 https://mapterhorn.com/data-access/ 为准：
 *   https://download.mapterhorn.com/planet.pmtiles
 *
 * 大文件缓存于 TMPDIR/scratch，不进 git（public/data/dem/*.pmtiles 已 gitignore）。
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMain } from '../lib/cli';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, '../..');
const MAX_BYTES = 100 * 1024 * 1024;
const PLANET_URL = 'https://download.mapterhorn.com/planet.pmtiles';
const REGION = join(ROOT, 'data-src', 'dem', 'mvp-region.geojson');

function scratchDir(): string {
  const base = process.env.TMPDIR || '/tmp';
  const dir = join(base, 'chm-dem-build');
  mkdirSync(dir, { recursive: true });
  return dir;
}

function findPmtiles(): string {
  const candidates = ['pmtiles', join(ROOT, 'node_modules', '.bin', 'pmtiles')];
  for (const bin of candidates) {
    const probe = spawnSync(bin, ['version'], { encoding: 'utf8' });
    if (probe.status === 0) return bin;
  }
  throw new Error('pmtiles CLI not found (install go-pmtiles or ensure PATH)');
}

function runExtract(args: string[]): void {
  const bin = findPmtiles();
  console.log(`dem: ${bin} extract ${args.join(' ')}`);
  const result = spawnSync(bin, ['extract', ...args], { stdio: 'inherit' });
  if (result.status !== 0) {
    throw new Error(`pmtiles extract failed with status ${result.status}`);
  }
}

function writeManifests(rootDir: string): void {
  const builtAt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const demDir = join(rootDir, 'public', 'data', 'dem');
  const sourcesPath = join(demDir, 'SOURCES.json');
  if (!existsSync(sourcesPath)) {
    writeFileSync(
      sourcesPath,
      `${JSON.stringify(
        [
          {
            file: 'dem-cn-z7.pmtiles',
            sources: [{ id: 'copernicus-glo30', license: 'LicenseRef-Copernicus-DEM' }],
            builtAt,
            script: 'scripts/build/dem.ts',
          },
          {
            file: 'dem-mvp-z10.pmtiles',
            sources: [{ id: 'copernicus-glo30', license: 'LicenseRef-Copernicus-DEM' }],
            builtAt,
            script: 'scripts/build/dem.ts',
          },
        ],
        null,
        2,
      )}\n`,
    );
  }
  for (const name of ['dem-cn-z7', 'dem-mvp-z10']) {
    const sidePath = join(demDir, `${name}.sources.json`);
    if (!existsSync(sidePath)) {
      writeFileSync(
        sidePath,
        `${JSON.stringify(
          { sources: [{ id: 'copernicus-glo30', license: 'LicenseRef-Copernicus-DEM' }] },
          null,
          2,
        )}\n`,
      );
    }
  }
}

export function buildDem(rootDir: string = ROOT): void {
  mkdirSync(join(rootDir, 'public', 'data', 'dem'), { recursive: true });
  if (!existsSync(REGION)) {
    throw new Error(`missing region geojson: ${REGION}`);
  }

  const scratch = scratchDir();
  const cnOut = join(scratch, 'dem-cn-z7.pmtiles');
  const mvpOut = join(scratch, 'dem-mvp-z10.pmtiles');
  const cnDest = join(rootDir, 'public', 'data', 'dem', 'dem-cn-z7.pmtiles');
  const mvpDest = join(rootDir, 'public', 'data', 'dem', 'dem-mvp-z10.pmtiles');

  if (!existsSync(cnDest)) {
    runExtract([
      PLANET_URL,
      cnOut,
      '--bbox=73,3,135,54',
      '--minzoom=0',
      '--maxzoom=7',
      '--overfetch=0',
    ]);
    copyFileSync(cnOut, cnDest);
  } else {
    console.log(`dem: reuse existing ${cnDest}`);
  }

  if (!existsSync(mvpDest)) {
    runExtract([
      PLANET_URL,
      mvpOut,
      `--region=${REGION}`,
      '--minzoom=8',
      '--maxzoom=10',
      '--overfetch=0',
    ]);
    copyFileSync(mvpOut, mvpDest);
  } else {
    console.log(`dem: reuse existing ${mvpDest}`);
  }

  writeManifests(rootDir);

  for (const dest of [cnDest, mvpDest]) {
    const size = statSync(dest).size;
    if (size >= MAX_BYTES) {
      throw new Error(`dem package too large: ${dest} is ${size} bytes (limit ${MAX_BYTES})`);
    }
    console.log(`dem: ${dest} ${size} bytes`);
  }

  console.log('dem: wrote dem-cn-z7.pmtiles + dem-mvp-z10.pmtiles under public/data/dem/');
}

if (isMain(import.meta.url)) {
  try {
    buildDem();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
