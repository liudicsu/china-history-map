import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { booleanPointInPolygon, pointOnFeature } from '@turf/turf';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
import {
  type ValidPiece,
  checkCrossRegimeClipClaims,
  checkCrossRegimeOverlaps,
  checkPieceClaims,
  checkPieceOverlaps,
  checkTanAssemblyPriority,
} from '../../scripts/validate/territory';
import { NEIGHBOR_YEAR_NOTE } from '../../scripts/build/territory-reclip-chgis';
import { XIA_1111_ID } from '../../scripts/build/territory-clip-cross-regime';

/** TR-38：北宋 1111 第一批修补——川峡批京兆府 fid 22 退役、西夏按 RMS 让给陕西、组装优先级门禁、麟州北缘。 */
const repo = resolve(__dirname, '../..');
const DIR = 'data-src/regimes/territory';
const SONG_TAN = `${DIR}/pieces-tan-northern-song.geojson`;
const XIA_TAN = `${DIR}/pieces-tan-western-xia.geojson`;
const SONG_CHGIS = `${DIR}/pieces-chgis-northern-song.geojson`;
const UP_TAN = `${DIR}/upstream/tan-atlas`;
const SONG_TAN_CLAIMS = `${UP_TAN}/claims/pieces-tan-northern-song-claims.geojson`;
const XIA_CLAIMS = `${UP_TAN}/claims/pieces-tan-western-xia-claims.geojson`;
const SIDECAR_0525 = `${UP_TAN}/ikcest-m0525-song-yongxingjun-gcp.json`;
const JINGZHAO = 'piece:northern-song-tan-m0525-jingzhaofu-1111';
const OLD22 = 'piece:northern-song-tan-jingzhao-1111';
const OLD22_PRE = 'piece:northern-song-tan-jingzhao-1111-preclip';
const LINZHOU = 'piece:northern-song-tan-m0525-linzhou-jinningjun-1111';
const FUFENG = 'piece:northern-song-tan-m051b-fuzhou-fengzhou-1111';
const SIDECAR_051B = `${UP_TAN}/ikcest-m051b-song-fuzhou-fengzhou-gcp.json`;
const FUFENG_PRE = 'piece:northern-song-tan-m051b-fuzhou-fengzhou-1111-preclip';
/** 麟州治所（新秦，CHGIS v6 / 谭图读点约 110.482°E 38.95°N）。 */
const LINZHOU_SEAT = [110.482, 38.95];

interface Feature {
  type?: string;
  properties: Record<string, unknown> & { id: string; claims?: Record<string, unknown>[] };
  geometry: unknown;
}
interface Fc {
  type?: string;
  features: Feature[];
}
type Json = Record<string, unknown>;
const read = (root: string, rel: string) => JSON.parse(readFileSync(join(root, rel), 'utf8')) as Fc;
const readJson = (root: string, rel: string) =>
  JSON.parse(readFileSync(join(root, rel), 'utf8')) as Json;
const write = (root: string, rel: string, value: unknown) =>
  writeFileSync(join(root, rel), JSON.stringify(value));
const withCopy = (mutate: (root: string) => void, fn: (root: string) => void) => {
  const root = mkdtempSync(join(tmpdir(), 'chm-tr38-'));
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
const validPieces = (root: string): ValidPiece[] =>
  loadTerritoryPieces(root).items.map((located) => {
    const p = located.value.props as { id: string; regimeId: string; vf: number; vt: number };
    return { id: p.id, regimeId: p.regimeId, vf: p.vf, vt: p.vt, located } as ValidPiece;
  });
const fidOf = (f: Feature) => (f.properties.geomRef as { fid: number } | undefined)?.fid;
const contains = (f: Feature, pt: number[]) =>
  booleanPointInPolygon(pt as [number, number], f.geometry as never);
/** 把裁前 claim 面还原成一块正式 piece（去掉 claim 专用字段，补回 geomRef）。 */
const restoreFromClaim = (pre: Feature, id: string, fid: number): Feature => {
  const props: Record<string, unknown> = { ...pre.properties };
  for (const key of ['claimOf', 'clippedBy', 'retiredFid']) delete props[key];
  return {
    type: 'Feature',
    properties: { ...props, id, geomRef: { pkg: 'core', fid } } as Feature['properties'],
    geometry: pre.geometry,
  };
};

describe('@m1 territory data: 北宋 1111 第一批修补 (TR-38)', () => {
  const song = read(repo, SONG_TAN).features;
  const songClaims = read(repo, SONG_TAN_CLAIMS).features;

  it('@m1 (b) fid 22 retired: no piece, pre-clip geometry kept as school:source claim on 京兆府 fid 111', () => {
    expect(song.some((f) => fidOf(f) === 22 || f.properties.id === OLD22)).toBe(false);
    const jz = song.find((f) => f.properties.id === JINGZHAO)!;
    expect(fidOf(jz)).toBe(111);
    const c = jz.properties.claims!.find(
      (x) => x.id === 'northern-song-tan-jingzhao-1111-geometry-preclip',
    )!;
    expect([c.field, c.school, c.method]).toEqual(['geometry', 'source', 'derived']);
    expect(String(c.note)).toContain('ADR 0007');
    expect(String(c.note)).toContain('原 fid 22');
    expect(String(c.note)).toMatch(/裁掉约 \d+\.\d km²（TR-38）$/);
    const pre = songClaims.find((f) => f.properties.id === OLD22_PRE)!;
    expect(pre.properties.claimOf).toBe(JINGZHAO);
    expect(pre.properties.retiredFid).toBe(22);
    expect(pre.properties).not.toHaveProperty('geomRef');
  });

  it('@m1 (a) 西夏 fid 91 clipped by the 陕西 faces, pre-clip claim kept', () => {
    const xia = read(repo, XIA_TAN).features.find((f) => f.properties.id === XIA_1111_ID)!;
    expect(fidOf(xia)).toBe(91);
    const c = xia.properties.claims!.find(
      (x) => x.id === 'western-xia-tan-m0538-1111-geometry-preclip',
    )!;
    expect([c.field, c.school, c.method]).toEqual(['geometry', 'source', 'derived']);
    expect(String(c.note)).toContain('RMS 4395.1 m');
    expect(String(c.note)).toContain('ADR 0007');
    const pre = read(repo, XIA_CLAIMS).features.find(
      (f) => f.properties.id === `${XIA_1111_ID}-preclip`,
    )!;
    expect(pre.properties.claimOf).toBe(XIA_1111_ID);
    expect(pre.properties.clippedBy).toEqual(expect.arrayContaining([LINZHOU, JINGZHAO, FUFENG]));
  });

  it('@m1 (d) 麟州治所 in fid 92 (麟州·晋宁军), not in fid 137; 137 pre-clip claim kept', () => {
    const lz = song.find((f) => f.properties.id === LINZHOU)!;
    const ff = song.find((f) => f.properties.id === FUFENG)!;
    expect([fidOf(lz), fidOf(ff)]).toEqual([92, 137]);
    expect(contains(lz, LINZHOU_SEAT)).toBe(true);
    expect(contains(ff, LINZHOU_SEAT)).toBe(false);
    const c = ff.properties.claims!.find(
      (x) => x.id === 'northern-song-tan-m051b-fuzhou-fengzhou-1111-geometry-preclip',
    )!;
    expect(c.school).toBe('source');
    expect(String(c.note)).toContain('麟州');
    expect(String(c.note)).toContain('TR-38');
    expect(songClaims.find((f) => f.properties.id === FUFENG_PRE)!.properties.claimOf).toBe(FUFENG);
    const sc = readJson(repo, SIDECAR_0525) as { trace: { method: string } };
    expect(sc.trace.method).toContain('黄河以西');
  });

  it('@m1 (f) CHGIS neighbour-year pre-clip notes say 邻年近似，借 1111 谭图', () => {
    const fc = read(repo, SONG_CHGIS).features;
    for (const year of [1000, 1040, 1080]) {
      const f = fc.find((x) => x.properties.id === `piece:northern-song-chgis-${year}`)!;
      const notes = f.properties.claims!.map((c) => String(c.note));
      expect(notes.some((n) => n.includes(NEIGHBOR_YEAR_NOTE))).toBe(true);
    }
  });

  it('@m1 real data: same-regime overlap, assembly priority, reclip, claims and cross-regime gates are clean', () => {
    const pieces = loadTerritoryPieces(repo).items;
    expect(errors(checkPieceOverlaps(validPieces(repo)))).toEqual([]);
    expect(checkTanAssemblyPriority(pieces, repo)).toEqual([]);
    expect(checkCrossRegimeClipClaims(repo)).toEqual([]);
    expect(checkPieceClaims(pieces, repo)).toEqual([]);
    expect(errors(checkCrossRegimeOverlaps(validPieces(repo)))).toEqual([]);
  });
});

describe('@m1 territory gate: TR-38 negatives on copied real data', () => {
  it('@m1 negative: restore fid 22 (川峡批京兆府) → same-regime overlap + retired-fid errors', () => {
    withCopy(
      (root) => {
        const pre = read(root, SONG_TAN_CLAIMS).features.find(
          (f) => f.properties.id === OLD22_PRE,
        )!;
        const fc = read(root, SONG_TAN);
        fc.features.push(restoreFromClaim(pre, OLD22, 22));
        write(root, SONG_TAN, fc);
      },
      (root) => {
        const overlap = errors(checkPieceOverlaps(validPieces(root)));
        expect(overlap.some((m) => m.includes(OLD22) && m.includes(JINGZHAO))).toBe(true);
        const prio = errors(checkTanAssemblyPriority(loadTerritoryPieces(root).items, root));
        expect(prio.join('\n')).toContain(
          `${OLD22}（fid22）已由 ${JINGZHAO} 取代退役（TR-38），不得恢复`,
        );
      },
    );
  });

  it('@m1 negative: restore 西夏 pre-clip face → reclip gate + cross-regime overlap errors', () => {
    withCopy(
      (root) => {
        const pre = read(root, XIA_CLAIMS).features.find(
          (f) => f.properties.id === `${XIA_1111_ID}-preclip`,
        )!;
        const fc = read(root, XIA_TAN);
        fc.features.find((f) => f.properties.id === XIA_1111_ID)!.geometry = pre.geometry;
        write(root, XIA_TAN, fc);
      },
      (root) => {
        const reclip = errors(checkCrossRegimeClipClaims(root)).join('\n');
        expect(reclip).toMatch(
          new RegExp(
            `${XIA_1111_ID}: 当前面积 \\d+\\.\\d km² 与按当前谭图面重裁的 \\d+\\.\\d km² 不符`,
          ),
        );
        const cross = errors(checkCrossRegimeOverlaps(validPieces(root)));
        expect(
          cross.some((m) => m.includes(XIA_1111_ID) && m.includes('northern-song-tan-m05')),
        ).toBe(true);
      },
    );
  });

  it('@m1 negative: fabricated same-regime overlap in another file (北宋, 1111) → overlap error', () => {
    const FAKE = 'piece:northern-song-tan-fake-overlap-1111';
    withCopy(
      (root) => {
        const fc = read(root, SONG_TAN);
        const jz = fc.features.find((f) => f.properties.id === JINGZHAO)!;
        const at = pointOnFeature(jz as never).geometry.coordinates;
        const d = 0.05;
        const fake: Feature = {
          type: 'Feature',
          properties: { ...jz.properties, id: FAKE, geomRef: { pkg: 'core', fid: 9999 } },
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [at[0]! - d, at[1]! - d],
                [at[0]! + d, at[1]! - d],
                [at[0]! + d, at[1]! + d],
                [at[0]! - d, at[1]! + d],
                [at[0]! - d, at[1]! - d],
              ],
            ],
          },
        };
        delete fake.properties.claims;
        write(root, `${DIR}/pieces-tan-northern-song-b.geojson`, {
          type: 'FeatureCollection',
          features: [fake],
        });
      },
      (root) => {
        const pieces = validPieces(root);
        expect(pieces.filter((p) => p.id === FAKE)).toHaveLength(1);
        const msgs = errors(checkPieceOverlaps(pieces));
        expect(msgs.some((m) => m.includes(FAKE) && m.includes(JINGZHAO))).toBe(true);
      },
    );
  });

  for (const [label, rel, id] of [
    ['京兆府 fid 111 (原 fid 22)', SONG_TAN, JINGZHAO],
    ['西夏 fid 91', XIA_TAN, XIA_1111_ID],
    ['府州·丰州 fid 137', SONG_TAN, FUFENG],
  ] as const) {
    it(`@m1 negative: note removed from the ${label} pre-clip claim → claims gate error`, () => {
      withCopy(
        (root) => {
          const fc = read(root, rel);
          delete fc.features.find((f) => f.properties.id === id)!.properties.claims![0]!.note;
          write(root, rel, fc);
        },
        (root) => {
          const msgs = errors(checkPieceClaims(loadTerritoryPieces(root).items, root)).join('\n');
          expect(msgs).toMatch(
            new RegExp(`${id} claims\\[0\\]\\.school=source（原始来源值）须写 note`),
          );
        },
      );
    });
  }

  it('@m1 negative: #58-style assembly (low-RMS face yields to higher-RMS) → priority error', () => {
    withCopy(
      (root) => {
        // TR-49：m0525 / m0526 面已升 CCTS z12，其 ikcest sidecar 不再被 piece 引用；仍在用的
        // ikcest 组装 sidecar 只剩 m051b 府州·丰州（RMS 2622.3 m）。同一攻击：低 RMS 面记让给
        // 同层级（ikcest z9）更高 RMS 面，区域键（m0538:西夏）与 fid 键（fid91）各一。
        const sc = readJson(root, SIDECAR_051B) as {
          trace: { per_piece_km2: Record<string, { subtracted_km2: Record<string, number> }> };
        };
        sc.trace.per_piece_km2['府州·丰州']!.subtracted_km2 = {
          'm0538:西夏': 12.3,
          fid91: 4.5,
        };
        write(root, SIDECAR_051B, sc);
      },
      (root) => {
        const msgs = errors(checkTanAssemblyPriority(loadTerritoryPieces(root).items, root)).join(
          '\n',
        );
        expect(msgs).toContain(
          `${FUFENG}（ikcest z9，RMS 2622.3 m） 让给 ${XIA_1111_ID}（ikcest z9，RMS 4395.1 m） 12.3 km²：违反 ADR 0007`,
        );
        expect(msgs).toContain(
          `让给 ${XIA_1111_ID}（ikcest z9，RMS 4395.1 m） 4.5 km²：违反 ADR 0007`,
        );
      },
    );
  });

  it('@m1 negative: neighbour-year phrase dropped from CHGIS 1040 note → reclip gate error', () => {
    withCopy(
      (root) => {
        const fc = read(root, SONG_CHGIS);
        const f = fc.features.find((x) => x.properties.id === 'piece:northern-song-chgis-1040')!;
        for (const c of f.properties.claims!)
          c.note = String(c.note).replaceAll(`${NEIGHBOR_YEAR_NOTE}`, '借谭图');
        write(root, SONG_CHGIS, fc);
      },
      (root) => {
        const msgs = errors(checkCrossRegimeClipClaims(root)).join('\n');
        expect(msgs).toContain(`piece:northern-song-chgis-1040: 用邻年谭图面裁切`);
        expect(msgs).toContain(NEIGHBOR_YEAR_NOTE);
      },
    );
  });
});

describe('@m1 territory gate: TR-38 retired-fid guard after the superseder left its ikcest sidecar (TR-49)', () => {
  // 京兆府 / 耀州升 CCTS z12 后，ikcest m0525 sidecar 不再被主 locator 引用；fid22 退役记录靠 school:source
  // 几何 claim 的旧 locator（ikcest-tan-raster=m0525;gcpFile;region）追溯取代者。只读真实 piece 的深拷贝，sidecar 用仓库原件。
  const YAOZHOU = 'piece:northern-song-tan-m0525-yaozhou-1111';
  const base = loadTerritoryPieces(repo).items;
  const clone = () => structuredClone(base);
  const props = (items: typeof base, id: string) =>
    items.find((p) => p.value.props.id === id)!.value.props as Json & { claims: Json[] };
  const priority = (items: typeof base) => errors(checkTanAssemblyPriority(items, repo));
  const restore22 = (items: typeof base) => {
    const fake = structuredClone(items.find((p) => p.value.props.id === JINGZHAO)!);
    fake.value.props.id = OLD22;
    fake.value.props.geomRef = { ...(fake.value.props.geomRef as Json), fid: 22 };
    fake.value.props.claims = []; // 回库的是 fid22 本身，不带京兆府的 claims
    items.push(fake);
  };
  const ikcestClaims = (p: { claims: Json[] }) =>
    p.claims.filter((c) =>
      String((c.sources as Json[] | undefined)?.[0]?.locator ?? '').includes(
        'ikcest-tan-raster=m0525',
      ),
    );

  it('@m1 real data: both superseders are traced through exactly one claimed piece; no error', () => {
    const items = clone();
    expect(ikcestClaims(props(items, JINGZHAO)).length).toBeGreaterThan(0);
    expect(ikcestClaims(props(items, YAOZHOU)).length).toBeGreaterThan(0);
    expect(priority(items)).toEqual([]);
  });

  it('@m1 negative: fid 22 back in the library → error names the traced superseders', () => {
    const items = clone();
    restore22(items);
    const msgs = priority(items).join('\n');
    expect(msgs).toContain(`${OLD22}（fid22）已由 ${JINGZHAO} 取代退役（TR-38），不得恢复`);
    expect(msgs).toContain(`${OLD22}（fid22）已由 ${YAOZHOU} 取代退役（TR-38），不得恢复`);
  });

  it('@m1 negative: superseder lost its ikcest claim locator → untraceable error (and fid 22 still refused)', () => {
    const items = clone();
    const p = props(items, JINGZHAO);
    p.claims = p.claims.filter((c) => !ikcestClaims(p).includes(c));
    const msgs = priority(items).join('\n');
    expect(msgs).toMatch(/per_piece_km2\.京兆府 记有退役 fid22，但没有 piece .*取代者无法追溯/);
    restore22(items);
    expect(priority(items).join('\n')).toMatch(/jingzhao-1111（fid22）已由 .*京兆府 取代退役/);
  });

  it('@m1 negative: forged claim locator (wrong map_id) does not count as a trace', () => {
    const items = clone();
    const p = props(items, JINGZHAO);
    for (const c of ikcestClaims(p)) {
      const src = (c.sources as Json[])[0]!;
      src.locator = String(src.locator).replace(
        'ikcest-tan-raster=m0525',
        'ikcest-tan-raster=m0526',
      );
    }
    expect(priority(items).join('\n')).toMatch(/per_piece_km2\.京兆府 .*取代者无法追溯/);
  });

  it('@m1 negative: a second piece forging region=京兆府 on its claim → superseder not unique', () => {
    const items = clone();
    const forged = structuredClone(ikcestClaims(props(items, JINGZHAO))[0]!);
    forged.id = 'forged-geometry-pre-tr49';
    props(items, YAOZHOU).claims.push(forged);
    expect(priority(items).join('\n')).toMatch(
      new RegExp(
        `per_piece_km2\\.京兆府 的取代者不唯一：.*${YAOZHOU}|per_piece_km2\\.京兆府 的取代者不唯一：.*${JINGZHAO}`,
      ),
    );
  });

  it('@m1 negative: claim not school:source (e.g. alternative) is not evidence', () => {
    const items = clone();
    for (const c of ikcestClaims(props(items, YAOZHOU))) c.school = 'alternative';
    expect(priority(items).join('\n')).toMatch(/per_piece_km2\.耀州 .*取代者无法追溯/);
  });
});
