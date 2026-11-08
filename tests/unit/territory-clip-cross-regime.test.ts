import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CROSS_REGIME_CLIPS,
  clipCrossRegime,
  type CrossRegimeClip,
} from '../../scripts/build/territory-clip-cross-regime';
import type { PieceCollection } from '../../scripts/build/territory-clip-chgis-by-tan';
import jsts from 'jsts';

const repo = resolve(__dirname, '../..');
const rect = (x0: number, y0: number, w: number, h: number) => ({
  type: 'Polygon' as const,
  coordinates: [
    [
      [x0, y0],
      [x0 + w, y0],
      [x0 + w, y0 + h],
      [x0, y0 + h],
      [x0, y0],
    ],
  ],
});
const fc = (features: PieceCollection['features']): PieceCollection => ({
  type: 'FeatureCollection',
  features,
});
const clip: CrossRegimeClip = {
  targetFile: 't.geojson',
  targetId: 'piece:chgis-x',
  tanFile: 'tan.geojson',
  tanIds: ['piece:tan-y'],
  claimsFile: 'data-src/regimes/territory/upstream/c.geojson',
};
const inputs = () =>
  new Map<string, PieceCollection>([
    [
      't.geojson',
      fc([
        {
          type: 'Feature',
          properties: {
            id: 'piece:chgis-x',
            regimeId: 'regime:x',
            geomRef: { pkg: 'core', fid: 5 },
            sources: [{ id: 'chgis-v6' }],
          },
          geometry: rect(0, 0, 2, 1),
        },
      ]),
    ],
    [
      'tan.geojson',
      fc([
        {
          type: 'Feature',
          properties: { id: 'piece:tan-y', regimeId: 'regime:y' },
          geometry: rect(1, 0, 2, 1),
        },
      ]),
    ],
  ]);
const area = (g: unknown) => new jsts.io.GeoJSONReader().read(g).getArea();

describe('@m1 territory-clip-cross-regime (TR-33)', () => {
  it('@m1 clips target by Tan, moves pre-clip geometry into claims, keeps geomRef', () => {
    const { files, report } = clipCrossRegime(inputs(), [clip]);
    const target = files.get('t.geojson')!.features[0]!;
    expect(area(target.geometry)).toBeCloseTo(1, 4);
    expect(target.properties.geomRef).toEqual({ pkg: 'core', fid: 5 });
    const claims = target.properties.claims as {
      id: string;
      value: { pieceId: string };
      school: string;
      note: string;
    }[];
    expect(claims.map((c) => c.id)).toEqual(['chgis-x-geometry-preclip']);
    expect(claims[0]!.school).toBe('source');
    expect(claims[0]!.note).toMatch(/^谭图优先裁切前/);
    expect(claims[0]!.value.pieceId).toBe('piece:chgis-x-preclip');
    const pre = files.get(clip.claimsFile)!.features[0]!;
    expect(pre.properties).toMatchObject({ id: 'piece:chgis-x-preclip', claimOf: 'piece:chgis-x' });
    expect(pre.properties.geomRef).toBeUndefined();
    expect(pre.geometry).toEqual(rect(0, 0, 2, 1));
    expect(report[0]!.removedKm2).toBeGreaterThan(0);
    // 裁后与谭图无重叠
    const tan = files.get('tan.geojson')!.features[0]!;
    const r = new jsts.io.GeoJSONReader();
    expect(r.read(target.geometry).intersection(r.read(tan.geometry)).getArea()).toBe(0);
  });

  it('@m1 idempotent: second run re-clips from the stored pre-clip geometry', () => {
    const once = clipCrossRegime(inputs(), [clip]).files;
    const twice = clipCrossRegime(once, [clip]).files;
    expect(JSON.stringify([...twice])).toBe(JSON.stringify([...once]));
    expect(twice.get(clip.claimsFile)!.features).toHaveLength(1);
  });

  it('@m1 missing target or Tan piece → throws', () => {
    expect(() => clipCrossRegime(inputs(), [{ ...clip, targetId: 'piece:none' }])).toThrow(
      /找不到被裁 piece/,
    );
    expect(() => clipCrossRegime(inputs(), [{ ...clip, tanIds: ['piece:none'] }])).toThrow(
      /找不到谭图 piece/,
    );
  });

  it('@m1 Tan covering the whole target → throws (empty result needs review)', () => {
    const files = inputs();
    files.get('tan.geojson')!.features[0]!.geometry = rect(-1, -1, 5, 5);
    expect(() => clipCrossRegime(files, [clip])).toThrow(/为空/);
  });

  it('@m1 custom reason / tr (TR-36) go into the note; claims FC is named after its file', () => {
    const { files } = clipCrossRegime(inputs(), [
      { ...clip, reason: '同源裁切前：测试理由', tr: 'TR-36' },
    ]);
    const c = (files.get('t.geojson')!.features[0]!.properties.claims as { note: string }[])[0]!;
    expect(c.note).toMatch(
      /^同源裁切前：测试理由，已减去 piece:tan-y 重叠部分约 [\d.]+ km²（TR-36）$/,
    );
    expect(files.get(clip.claimsFile)!.name).toBe('c');
  });

  it('@m1 clip list (TR-36/37): 吴越 955/960 by 南唐, 成德 920 by 义武, 北宋 CHGIS 六年片 (1100/1111/1126 + 辽五道)', () => {
    expect(CROSS_REGIME_CLIPS.map((c) => [c.targetId, c.tanIds.length, c.tr ?? 'TR-33'])).toEqual([
      ['piece:western-xia-tan-m0538-1111', 0, 'TR-38'],
      ['piece:khitan-liao-tan-m051b-xijing-1111', 0, 'TR-39 / TR-40'],
      ['piece:khitan-liao-tan-m051b-nanjing-1111', 0, 'TR-40'],
      ['piece:chgis-wuyue-955', 1, 'TR-33'],
      ['piece:chgis-wuyue-960', 1, 'TR-33'],
      ['piece:chgis-chengde-920', 1, 'TR-36'],
      ['piece:northern-song-chgis-1000', 0, 'TR-37'],
      ['piece:northern-song-chgis-1040', 0, 'TR-37'],
      ['piece:northern-song-chgis-1080', 0, 'TR-37'],
      ['piece:northern-song-chgis-1100', 5, 'TR-37'],
      ['piece:northern-song-chgis-1111', 5, 'TR-36 / TR-37'],
      ['piece:northern-song-chgis-1126', 5, 'TR-37'],
    ]);
    expect(CROSS_REGIME_CLIPS[0]!.tanIdPattern?.source).toBe(
      '^piece:northern-song-tan-m05(?:25|26|1b)-',
    );
    // TR-39：辽西京道 fid 86 由 CCTS ad1111 z12 河东路面（fid 138–158）反裁；
    // TR-40：河北路面（fid 159 起）一并反裁 86，并单独反裁辽南京道 fid 85
    expect(CROSS_REGIME_CLIPS[1]!.tanIdPattern?.source).toBe(
      '^piece:northern-song-tan-h[db]-[a-z-]+-1111$',
    );
    expect(CROSS_REGIME_CLIPS[2]!.tanIdPattern?.source).toBe(
      '^piece:northern-song-tan-hb-[a-z-]+-1111$',
    );
    for (const c of CROSS_REGIME_CLIPS.filter((x) => x.targetId.startsWith('piece:northern-song')))
      expect(c.sameRegimeTanFile).toBe(
        'data-src/regimes/territory/pieces-tan-northern-song.geojson',
      );
  });

  it('@m1 repo data is already at the clipped fixed point', () => {
    const rels = new Set(
      CROSS_REGIME_CLIPS.flatMap((c) => [c.targetFile, c.tanFile, c.claimsFile]),
    );
    const files = new Map<string, PieceCollection>();
    for (const rel of rels) {
      files.set(rel, JSON.parse(readFileSync(resolve(repo, rel), 'utf8')) as PieceCollection);
    }
    const { files: out } = clipCrossRegime(files);
    for (const c of CROSS_REGIME_CLIPS) {
      const before = files.get(c.targetFile)!.features.find((f) => f.properties.id === c.targetId);
      const after = out.get(c.targetFile)!.features.find((f) => f.properties.id === c.targetId);
      expect(after).toEqual(before);
    }
    // 全库重裁一遍（TR-39 起辽西京道要与 21 块河东面求差），单跑约 9 s，超过 unit 默认 5 s。
    // box 慢 / 与其它 vitest 争用时可超 120 s；只加长本条 timeout，断言不变。
    // TR-49：box 实测本条 2731 s（maxWorkers 1、无其它重进程），按约 1.5× 设 4 200 s；断言不变。
  }, 4_200_000);
});
