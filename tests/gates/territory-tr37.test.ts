import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
import { pointOnFeature } from '@turf/turf';
import {
  SONG_1126_CLIPPED_ID,
  type ValidPiece,
  checkCrossRegimeClipClaims,
  checkCrossRegimeOverlaps,
  checkPieceClaims,
  checkSong1126NotLiao,
  checkTanAtlasPieces,
} from '../../scripts/validate/territory';
import { LIAO_1111_TAN_IDS } from '../../scripts/build/territory-clip-cross-regime';

const repo = resolve(__dirname, '../..');
const DIR = 'data-src/regimes/territory';
const SONG_CHGIS = `${DIR}/pieces-chgis-northern-song.geojson`;
const LIAO_TAN = `${DIR}/pieces-tan-liao.geojson`;
const XIA_TAN = `${DIR}/pieces-tan-western-xia.geojson`;
const SONG_TAN = `${DIR}/pieces-tan-northern-song.geojson`;
const UP_TAN = `${DIR}/upstream/tan-atlas`;
const SIDECAR_0525 = `${UP_TAN}/ikcest-m0525-song-yongxingjun-gcp.json`;
const SIDECAR_0526 = `${UP_TAN}/ikcest-m0526-song-qinfeng-gcp.json`;
const SIDECAR_051B = `${UP_TAN}/ikcest-m051b-song-fuzhou-fengzhou-gcp.json`;
const SIDECAR_SX_HUI = `${UP_TAN}/ad1111-sx-huizhou-gcp.json`;
const FUFENG = 'piece:northern-song-tan-m051b-fuzhou-fengzhou-1111';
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
          /piece:northern-song-chgis-1126: 当前面积 \d+\.\d km² 与按当前谭图面重裁的 \d+\.\d km² 不符/,
        );
      },
    );
  });
});

/** 北宋 1111 第一批（ikcest 陕西：m0525 永兴军路 + m0526 秦凤路），TR-37。 */
const SHAANXI = /^piece:northern-song-tan-m052[56]-[a-z-]+-1111$/;
const validPieces = (root: string): ValidPiece[] =>
  loadTerritoryPieces(root).items.map((located) => {
    const p = located.value.props as { id: string; regimeId: string; vf: number; vt: number };
    return { id: p.id, regimeId: p.regimeId, vf: p.vf, vt: p.vt, located } as ValidPiece;
  });
/** 一个以 [lng, lat] 为中心、边长 d 度的方块。 */
const square = (c: number[], d: number) => ({
  type: 'Polygon',
  coordinates: [
    [
      [c[0]! - d / 2, c[1]! - d / 2],
      [c[0]! + d / 2, c[1]! - d / 2],
      [c[0]! + d / 2, c[1]! + d / 2],
      [c[0]! - d / 2, c[1]! + d / 2],
      [c[0]! - d / 2, c[1]! - d / 2],
    ],
  ],
});

describe('@m1 territory data: 北宋 1111 第一批 陕西 (ikcest m0525 / m0526, TR-37)', () => {
  const song = read(repo, SONG_TAN).features.filter((f) => SHAANXI.test(f.properties.id));

  it('@m1 45 州级面, fid 92–136, tan-atlas low；TR-49 gcpFile → CCTS ad1111 z12 sidecar', () => {
    expect(song).toHaveLength(45);
    const fids = song
      .map((f) => (f.properties.geomRef as { fid: number }).fid)
      .sort((a, b) => a - b);
    expect(fids[0]).toBe(92);
    expect(fids.at(-1)).toBe(136);
    expect(new Set(fids).size).toBe(45);
    for (const f of song) {
      const p = f.properties as unknown as Record<string, unknown> & {
        sources: { locator: string }[];
      };
      expect([p.regimeId, p.vf, p.vt, p.confidence]).toEqual([
        'regime:northern-song',
        1111,
        1111,
        'low',
      ]);
      const slug = f.properties.id
        .split('-tan-')[1]!
        .replace(/-1111$/, '')
        .replace(/^m052[56]-/, '');
      expect(p.sources[0]!.locator).toContain('ccts-wmts=ad1111;z=12;');
      expect(p.sources[0]!.locator).toContain(`gcpFile=${UP_TAN}/ad1111-sx-${slug}-gcp.json;`);
      expect(f.properties.claims?.some((c) => String(c.id).endsWith('-geometry-pre-tr49'))).toBe(
        true,
      );
    }
  });

  it('@m1 historical ikcest sidecars (kept after TR-49): ≥4 治所 GCP, RMS ≤ 5 km, sheet year 1111 read from the sheet', () => {
    for (const rel of [SIDECAR_0525, SIDECAR_0526]) {
      const sc = JSON.parse(readFileSync(join(repo, rel), 'utf8')) as Record<string, unknown> & {
        sheet_year: { year: number; verified: boolean };
        residuals: unknown[];
      };
      expect(sc.gcp_count as number).toBeGreaterThanOrEqual(4);
      expect(sc.residuals).toHaveLength(sc.gcp_count as number);
      expect(sc.rms_m as number).toBeLessThanOrEqual(5000);
      expect(sc.license).toBe('uncertain');
      expect(sc.sheet_year).toMatchObject({ year: 1111, verified: true });
    }
  });

  it('@m1 real data: tan gate, claims gate and 辽宋夏金 cross-regime overlap gate are clean', () => {
    const pieces = loadTerritoryPieces(repo).items;
    expect(checkTanAtlasPieces(pieces, repo)).toEqual([]);
    expect(checkPieceClaims(pieces, repo)).toEqual([]);
    expect(errors(checkCrossRegimeOverlaps(validPieces(repo)))).toEqual([]);
  });
});

describe('@m1 territory gate: 北宋 1111 第一批 negatives (TR-37)', () => {
  it('@m1 negative: sidecar tamper (rms_m / map_id) → tan gate error', () => {
    withCopy(
      (root) => {
        // TR-49：陕西 45 面已改指 CCTS sidecar，旧 m0525 / m0526 sidecar 不再被 piece 引用；
        // 篡改对象改为仍在用的会州 CCTS sidecar（rms_m）与府州·丰州 ikcest m051b sidecar（map_id）。
        const sc = JSON.parse(readFileSync(join(root, SIDECAR_SX_HUI), 'utf8')) as Record<
          string,
          unknown
        >;
        sc.rms_m = 999;
        writeFileSync(join(root, SIDECAR_SX_HUI), JSON.stringify(sc));
        const sc2 = JSON.parse(readFileSync(join(root, SIDECAR_051B), 'utf8')) as Record<
          string,
          unknown
        >;
        sc2.map_id = 'm0525';
        writeFileSync(join(root, SIDECAR_051B), JSON.stringify(sc2));
      },
      (root) => {
        const msgs = errors(checkTanAtlasPieces(loadTerritoryPieces(root).items, root)).join('\n');
        expect(msgs).toMatch(/ad1111-sx-huizhou-gcp\.json.*rms_m \(999\)/);
        expect(msgs).toMatch(/locator ikcest-tan-raster \(m051b\) 与 map_id \(m0525\) 不一致/);
      },
    );
  });

  for (const [label, rel, otherId, songSlug] of [
    ['西夏', XIA_TAN, 'piece:western-xia-tan-m0538-1111', 'm0526-huizhou'],
    ['辽', LIAO_TAN, 'piece:khitan-liao-tan-m051b-xijing-1111', 'm0525-linzhou-jinningjun'],
  ] as const) {
    it(`@m1 negative: a 陕西 piece overlapping ${label} by > 1 km² → cross-regime overlap error`, () => {
      const songId = `piece:northern-song-tan-${songSlug}-1111`;
      withCopy(
        (root) => {
          const other = read(root, rel).features.find((x) => x.properties.id === otherId)!;
          const at = pointOnFeature(other as never).geometry.coordinates;
          const fc = read(root, SONG_TAN);
          // ~0.1° 方块（约 100 km²）放进对方面内
          fc.features.find((x) => x.properties.id === songId)!.geometry = square(at, 0.1);
          writeFileSync(join(root, SONG_TAN), JSON.stringify(fc));
        },
        (root) => {
          const msgs = errors(checkCrossRegimeOverlaps(validPieces(root)));
          expect(msgs.some((m) => m.includes(songId) && m.includes(otherId))).toBe(true);
        },
      );
    });
  }

  it('@m1 negative: note removed from the CHGIS 1111 pre-clip claim → claims gate error', () => {
    withCopy(
      (root) => {
        const fc = read(root, SONG_CHGIS);
        const f = fc.features.find((x) => x.properties.id === 'piece:northern-song-chgis-1111')!;
        delete f.properties.claims![0]!.note;
        writeFileSync(join(root, SONG_CHGIS), JSON.stringify(fc));
      },
      (root) => {
        const msgs = errors(checkPieceClaims(loadTerritoryPieces(root).items, root));
        expect(msgs.join('\n')).toMatch(
          /piece:northern-song-chgis-1111 claims\[0\]\.school=source（原始来源值）须写 note/,
        );
      },
    );
  });
});

describe('@m1 territory data: 北宋 1111 第一批 河东 府州·丰州 (ikcest m051b, TR-37)', () => {
  it('@m1 fid 137, sidecar on the 辽 m051b sheet: ≥4 GCP, RMS ≤ 5 km, sheet year unread → 1111 verified:false', () => {
    const f = read(repo, SONG_TAN).features.find((x) => x.properties.id === FUFENG)!;
    expect((f.properties.geomRef as { fid: number }).fid).toBe(137);
    const loc = (f.properties.sources as { locator: string }[])[0]!.locator;
    expect(loc).toContain(`gcpFile=${SIDECAR_051B};`);
    expect(loc).toContain('region=府州·丰州');
    const sc = JSON.parse(readFileSync(join(repo, SIDECAR_051B), 'utf8')) as Record<
      string,
      unknown
    >;
    expect(sc.gcp_count as number).toBeGreaterThanOrEqual(4);
    expect(sc.rms_m as number).toBeLessThanOrEqual(5000);
    expect(sc.sheet_year).toMatchObject({ year: 1111, verified: false });
  });

  it('@m1 negative: 府州·丰州 pushed > 1 km² into 辽 西京道 → cross-regime overlap error', () => {
    withCopy(
      (root) => {
        const other = read(root, LIAO_TAN).features.find(
          (x) => x.properties.id === 'piece:khitan-liao-tan-m051b-xijing-1111',
        )!;
        const at = pointOnFeature(other as never).geometry.coordinates;
        const fc = read(root, SONG_TAN);
        fc.features.find((x) => x.properties.id === FUFENG)!.geometry = square(at, 0.1);
        writeFileSync(join(root, SONG_TAN), JSON.stringify(fc));
      },
      (root) => {
        const msgs = errors(checkCrossRegimeOverlaps(validPieces(root)));
        expect(msgs.some((m) => m.includes(FUFENG))).toBe(true);
      },
    );
  });

  it('@m1 negative: 府州·丰州 sidecar gcp_count tampered → tan gate error', () => {
    withCopy(
      (root) => {
        const sc = JSON.parse(readFileSync(join(root, SIDECAR_051B), 'utf8')) as Record<
          string,
          unknown
        >;
        sc.gcp_count = 3;
        writeFileSync(join(root, SIDECAR_051B), JSON.stringify(sc));
      },
      (root) => {
        const msgs = errors(checkTanAtlasPieces(loadTerritoryPieces(root).items, root)).join('\n');
        expect(msgs).toMatch(/gcp_count \(3\) 少于 4/);
      },
    );
  });
});
