import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { assignProvince, assignOrphanProvince, runBasemapBuild } from '../../scripts/build/basemap';
import { BASEMAP_LAYERS, DASH10_FILE } from '../../scripts/lib/basemap';
import { ROOT_DIR } from '../../scripts/lib/io';

const DASH10_MESSAGE = 'dash10.reviewed=false：release 构建失败（第 10 段断续线未签核，DATA §1.3）';

describe('basemap province assignment', () => {
  it('assigns CHN units from iso_3166_2', () => {
    expect(assignProvince('CHN', 'CN-AH', '安徽')).toEqual({ code: 'CN-AH', name_zh: '安徽' });
  });

  it('rejects CHN units without a valid CN-xx code', () => {
    expect(() => assignProvince('CHN', 'X-XX', '安徽')).toThrow(/CN-xx/);
    expect(() => assignProvince('CHN', null, '安徽')).toThrow(/CN-xx/);
  });

  it('maps TW-KIN to CN-FJ and other Taiwan units to CN-TW', () => {
    expect(assignProvince('TWN', 'TW-KIN', '金门县')).toEqual({ code: 'CN-FJ', name_zh: '福建省' });
    expect(assignProvince('TWN', 'TW-TPE', '台北市')).toEqual({ code: 'CN-TW', name_zh: '台湾省' });
  });

  it('maps HKG and MAC to SAR codes and 其余 to null (orphan)', () => {
    expect(assignProvince('HKG', 'HK-X15', '元朗区')).toEqual({
      code: 'CN-HK',
      name_zh: '香港特别行政区',
    });
    expect(assignProvince('MAC', 'MO-XX', '澳门')).toEqual({
      code: 'CN-MO',
      name_zh: '澳门特别行政区',
    });
    expect(assignProvince('IND', null, null)).toBeNull();
  });

  it('assigns an orphan to the assigned unit with the largest overlap', () => {
    const square = (x: number, y: number) => ({
      type: 'Polygon' as const,
      coordinates: [
        [
          [x, y],
          [x + 1, y],
          [x + 1, y + 1],
          [x, y + 1],
          [x, y],
        ],
      ],
    });
    const sharedEdgeProposal = {
      shapeName: '共享西边的邻区',
      assignment: { code: 'CN-XZ', name_zh: '西藏自治区' },
      geometry: square(89, 29),
    };
    const cornerProposal = {
      shapeName: '角点相接的邻区',
      assignment: { code: 'CN-YN', name_zh: '云南省' },
      geometry: square(91, 28),
    };
    const chap = assignOrphanProvince({ shapeName: 'Motuoxian', geometry: square(90, 29) }, [
      cornerProposal,
      sharedEdgeProposal,
    ]);
    expect(chap).toEqual({ code: 'CN-XZ', name_zh: '西藏自治区' });
    expect(() =>
      assignOrphanProvince({ shapeName: '远地', geometry: square(120, 30) }, [
        sharedEdgeProposal,
        cornerProposal,
      ]),
    ).toThrow(/找不到已归属的相邻单元/);
  });
});

describe('basemap build gate (@m1)', () => {
  it('rejects release builds when dash10 is not signed off (<2 s)', async () => {
    const started = performance.now();
    await expect(runBasemapBuild({ root: ROOT_DIR, buildKind: 'release' })).rejects.toThrow(
      DASH10_MESSAGE,
    );
    expect(performance.now() - started).toBeLessThan(2000);
  });

  it('CLI --only=basemap fails fast in release mode with the dash10 message', () => {
    const result = spawnSync('npx', ['tsx', 'scripts/build/index.ts', '--only=basemap'], {
      cwd: ROOT_DIR,
      env: { ...process.env, BUILD_KIND: 'release' },
      timeout: 60_000,
      encoding: 'utf8',
    });
    expect(result.status).not.toBe(0);
    expect(`${result.stderr ?? ''}${result.stdout ?? ''}`).toContain(DASH10_MESSAGE);
  });

  it('forms the pmtiles layer options from BASEMAP_LAYERS', () => {
    expect(BASEMAP_LAYERS).toEqual([
      'country',
      'province',
      'sar',
      'neighbor',
      'border',
      'dash',
      'scs_islands',
      'coast',
    ]);
    expect(DASH10_FILE).toBe('data-src/basemap/dash10.geojson');
  });
});
