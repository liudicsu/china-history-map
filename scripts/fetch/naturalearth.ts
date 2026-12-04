/**
 * Natural Earth 5.1.1 basemap fetcher.
 *
 * All files are pinned by the commit behind tag `v5.1.1`, so re-running the
 * fetch always produces the same bytes as the release.
 */

import { join } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import {
  downloadPinned,
  type PinnedDownloadOptions,
  type PinnedFile,
} from '../lib/pinned-download';

export const NE_VERSION = '5.1.1';
export const NE_TAG = 'v5.1.1';
export const NE_COMMIT = '9380cca83db5f9aef52d5e762765100745f84b27';
export const NE_REPO = 'nvkelso/natural-earth-vector';
export const NE_OUT_DIR = 'data-raw/naturalearth/v5.1.1';
/** Committed pin-matching bytes for CI when Actions cache misses (TR-133). */
export const NE_FROZEN_DIR = 'data-src/fetch-frozen/naturalearth/v5.1.1';

export const NE_FILES: (PinnedFile & { layer: string; gitBlobSha: string })[] = [
  {
    file: 'ne_10m_coastline.geojson',
    layer: 'coastline',
    url: `https://raw.githubusercontent.com/${NE_REPO}/${NE_COMMIT}/geojson/ne_10m_coastline.geojson`,
    sha256: '6f75ae0e0de157b14946e2255eb1f5486d9a13819032e26d4610852d296788f6',
    bytes: 10110735,
    gitBlobSha: 'ff2cb1a203a39eff0d202302b72e234733dd9bdf',
  },
  {
    file: 'ne_10m_lakes.geojson',
    layer: 'lakes',
    url: `https://raw.githubusercontent.com/${NE_REPO}/${NE_COMMIT}/geojson/ne_10m_lakes.geojson`,
    sha256: '2d036f53dedec578001c5c30c2959ee7d4eebc1306900fa4367c49929ec8f2d9',
    bytes: 5043554,
    gitBlobSha: 'e48ec603e0943b62f8c81960fb990bb6bab4a4a8',
  },
  {
    file: 'ne_10m_rivers_lake_centerlines.geojson',
    layer: 'rivers',
    url: `https://raw.githubusercontent.com/${NE_REPO}/${NE_COMMIT}/geojson/ne_10m_rivers_lake_centerlines.geojson`,
    sha256: 'bb854a900ecbd3b408df46d5e16e3e0f974ba55993f9d8b5c26e855273c0905a',
    bytes: 7307743,
    gitBlobSha: '61a0d7137a6ff1113cc259525e7479c63d5fec86',
  },
  {
    file: 'ne_10m_admin_0_countries_chn.geojson',
    layer: 'admin_0_countries_chn',
    url: `https://raw.githubusercontent.com/${NE_REPO}/${NE_COMMIT}/geojson/ne_10m_admin_0_countries_chn.geojson`,
    sha256: 'a13bf5f310fde87bc0a5f994f8ce9bd706cc198d8ee37d221e61c2546b945372',
    bytes: 13205107,
    gitBlobSha: '464406c710df1add2c6025b1c90b67c207b4002b',
  },
  {
    file: 'ne_10m_admin_0_boundary_lines_maritime_indicator_chn.geojson',
    layer: 'boundary_lines_maritime_indicator_chn',
    url: `https://raw.githubusercontent.com/${NE_REPO}/${NE_COMMIT}/geojson/ne_10m_admin_0_boundary_lines_maritime_indicator_chn.geojson`,
    sha256: '6d8649e20b41a944937cbca983052c99c74662e681e7551c3936aff40cbfc17b',
    bytes: 14655,
    gitBlobSha: '5eaccafc2059c18711e21e83fc64d28209db16cc',
  },
  // 只用于把 ADM2 单元归入省份（最大重叠），其几何不发布。
  {
    file: 'ne_10m_admin_1_states_provinces.geojson',
    layer: 'admin_1_states_provinces',
    url: `https://raw.githubusercontent.com/${NE_REPO}/${NE_COMMIT}/geojson/ne_10m_admin_1_states_provinces.geojson`,
    sha256: '22d0e3ad85eb3e27f17cabf8ba2d50e554fbc27a87796ff891d958185da62fb5',
    bytes: 40726851,
    gitBlobSha: '4a8438f98ac7dfec7dc1739b1eaf91398ad33f22',
  },
  // 只用于补金门（烈屿）、马祖列岛与乌丘的小岛面（并入 CN-FJ），不发布整层几何。
  {
    file: 'ne_10m_minor_islands.geojson',
    layer: 'minor_islands',
    url: `https://raw.githubusercontent.com/${NE_REPO}/${NE_COMMIT}/geojson/ne_10m_minor_islands.geojson`,
    sha256: '8c933ca7a4760256bdc46408355706e39764b0fa01c160c28888b90b4faec29f',
    bytes: 1320514,
    gitBlobSha: '0b0f8adeb4fba6f5fd94b1e0881f48b363de2c3e',
  },
];

export async function runNaturalEarthFetch(options?: PinnedDownloadOptions): Promise<void> {
  const rootDir = options?.rootDir ?? ROOT_DIR;
  const seedDirs = [join(rootDir, NE_FROZEN_DIR), ...(options?.seedDirs ?? [])];
  await downloadPinned(
    NE_FILES,
    NE_OUT_DIR,
    {
      name: 'naturalearth',
      version: NE_VERSION,
      tag: NE_TAG,
      commit: NE_COMMIT,
      license: 'PD',
    },
    { ...options, rootDir, seedDirs },
  );
}

if (isMain(import.meta.url)) {
  runNaturalEarthFetch().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
