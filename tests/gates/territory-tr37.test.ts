import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
import {
  SONG_1126_CLIPPED_ID,
  checkCrossRegimeClipClaims,
  checkSong1126NotLiao,
} from '../../scripts/validate/territory';
import { LIAO_1111_TAN_IDS } from '../../scripts/build/territory-clip-cross-regime';

const repo = resolve(__dirname, '../..');
const DIR = 'data-src/regimes/territory';
const SONG_CHGIS = `${DIR}/pieces-chgis-northern-song.geojson`;
const LIAO_TAN = `${DIR}/pieces-tan-liao.geojson`;
const SONG_CLAIMS = `${DIR}/upstream/chgis-v6/claims/pieces-chgis-northern-song-claims.geojson`;

interface Fc {
  features: {
    properties: Record<string, unknown> & { id: string; claims?: Record<string, unknown>[] };
    geometry: unknown;
  }[];
}
const read = (root: string, rel: string) => JSON.parse(readFileSync(join(root, rel), 'utf8')) as Fc;
/** 拷一份 territory 目录到临时根，改完跑 fn。 */
const withCopy = (mutate: (root: string) => void, fn: (root: string) => void) => {
  const root = mkdtempSync(join(tmpdir(), 'chm-tr37-'));
  try {
    cpSync(join(repo, DIR), join(root, DIR), { recursive: true });
    mutate(root);
    fn(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};
const errors = (issues: { level: string; message: string }[]) =>
  issues.filter((i) => i.level === 'error').map((i) => i.message);

describe('@m1 territory data: 北宋 CHGIS 1100 / 1126 易蔚应 by 辽 1111 谭图 (TR-37 b)', () => {
  const song = read(repo, SONG_CHGIS);
  const claimsFc = read(repo, SONG_CLAIMS);
  for (const year of [1100, 1126]) {
    it(`@m1 ${year}: pre-clip claim (school source, ADR 0007) clipped by the 5 辽 1111 道`, () => {
      const f = song.features.find((x) => x.properties.id === `piece:northern-song-chgis-${year}`)!;
      const c = f.properties.claims!.find(
        (x) => x.id === `northern-song-chgis-${year}-geometry-preclip`,
      )!;
      expect([c.field, c.school, c.method]).toEqual(['geometry', 'source', 'derived']);
      expect(String(c.note)).toMatch(new RegExp(`^谭图优先裁切前：CHGIS V6 北宋 ${year}`));
      expect(String(c.note)).toContain('易州 / 蔚州 / 应州');
      expect(String(c.note)).toContain('ADR 0007');
      expect(String(c.note)).toMatch(/重叠部分约 \d+\.\d km²（TR-37）$/);
      if (year === 1126) expect(String(c.note)).toContain('待金 1200 补，不画成辽');
      const pre = claimsFc.features.find(
        (x) => x.properties.id === `piece:northern-song-chgis-${year}-preclip`,
      )!;
      expect(pre.properties.claimOf).toBe(`piece:northern-song-chgis-${year}`);
      expect(pre.properties.clippedBy).toEqual(expect.arrayContaining([...LIAO_1111_TAN_IDS]));
    });
  }

  it('@m1 real data: reclip gate and 1126-not-辽 gate are clean', () => {
    expect(checkCrossRegimeClipClaims(repo)).toEqual([]);
    expect(checkSong1126NotLiao(loadTerritoryPieces(repo).items, repo)).toEqual([]);
  });
});

describe('@m1 territory gate: TR-37 negatives on copied real data', () => {
  it('@m1 negative ④: 1126 易蔚应 labelled 辽 (西京道 vt → 1126) → error', () => {
    withCopy(
      (root) => {
        const fc = read(root, LIAO_TAN);
        const f = fc.features.find(
          (x) => x.properties.id === 'piece:khitan-liao-tan-m051b-xijing-1111',
        )!;
        f.properties.vt = 1126;
        writeFileSync(join(root, LIAO_TAN), JSON.stringify(fc));
      },
      (root) => {
        const msgs = errors(checkSong1126NotLiao(loadTerritoryPieces(root).items, root));
        expect(msgs).toHaveLength(1);
        expect(msgs[0]).toMatch(
          /^辽 piece piece:khitan-liao-tan-m051b-xijing-1111 在 1126 年覆盖北宋 CHGIS 1126 被裁去的易州 \/ 蔚州 \/ 应州一带约 \d+\.\d km²/,
        );
        expect(msgs[0]).toContain('不得画成辽');
      },
    );
  });

  it('@m1 negative ④: a 辽 piece valid only in 1111 does not trip the 1126 gate', () => {
    expect(SONG_1126_CLIPPED_ID).toBe('piece:northern-song-chgis-1126');
    expect(checkSong1126NotLiao(loadTerritoryPieces(repo).items, repo)).toEqual([]);
  });

  it('@m1 negative (d): stale pre-clip note km² (clip run out of order) → reclip gate error', () => {
    withCopy(
      (root) => {
        const fc = read(root, SONG_CHGIS);
        const f = fc.features.find((x) => x.properties.id === 'piece:northern-song-chgis-1100')!;
        const c = f.properties.claims![0]!;
        c.note = String(c.note).replace(/重叠部分约 [\d.]+ km²/, '重叠部分约 1.0 km²');
        writeFileSync(join(root, SONG_CHGIS), JSON.stringify(fc));
      },
      (root) => {
        const msgs = errors(checkCrossRegimeClipClaims(root));
        expect(msgs).toHaveLength(1);
        expect(msgs[0]).toMatch(
          /^piece:northern-song-chgis-1100: 裁前 claim note 记减去约 1\.0 km²/,
        );
        expect(msgs[0]).toContain('territory:reclip-chgis');
      },
    );
  });

  it('@m1 negative (d): geometry restored to pre-clip but claim kept → reclip gate error', () => {
    withCopy(
      (root) => {
        const fc = read(root, SONG_CHGIS);
        const pre = read(root, SONG_CLAIMS).features.find(
          (x) => x.properties.id === 'piece:northern-song-chgis-1126-preclip',
        )!;
        fc.features.find((x) => x.properties.id === 'piece:northern-song-chgis-1126')!.geometry =
          pre.geometry;
        writeFileSync(join(root, SONG_CHGIS), JSON.stringify(fc));
      },
      (root) => {
        const msgs = errors(checkCrossRegimeClipClaims(root));
        expect(msgs.join('\n')).toMatch(
          /piece:northern-song-chgis-1126: 裁前面积 − 当前面积 = 0\.0 km²/,
        );
      },
    );
  });
});
