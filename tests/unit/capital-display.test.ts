import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  displayCapitalName,
  isCapitalShownInYear,
  visibleCapitals,
} from '../../src/map/capital-display';
import { REGIME_REGION, legendWithoutTerritoryGroups } from '../../src/map/legend-groups';
import { TerritoryLegend } from '../../src/map/TerritoryLegend';
import {
  CAPITALS_HIDDEN_WHEN_SITE_REPAINTED,
  hiddenCapitalIds,
  paintedRegimes,
  type TerritoryIndex,
} from '../../src/map/territory';
import { loadCapitals, loadRegimes, loadTerritoryPieces } from '../../scripts/lib/regimes';
import { loadBorrowEntryYears } from '../../scripts/lib/territory-borrow';

describe('@m1 TR-84 capital period names', () => {
  it('@m1 display name is the data name (TR-95: capitals.yaml already holds 时称)', () => {
    expect(displayCapitalName({ id: 'capital:khitan-liao-lindong', name: '上京临潢府' })).toBe(
      '上京临潢府',
    );
    expect(displayCapitalName({ id: 'capital:jin-huining', name: '會寧府' })).toBe('會寧府');
  });

  it('@m1 960 shows the Northern Song Kaifeng point and hides Later Zhou', () => {
    const laterZhou = {
      id: 'capital:later-zhou-kaifeng',
      regimeId: 'regime:later-zhou',
      name: '开封府（东京）',
      from: 951,
      to: 960,
      lng: 114.3,
      lat: 34.8,
    };
    const song = {
      id: 'capital:northern-song-bianliang',
      regimeId: 'regime:northern-song',
      name: '开封府（东京）',
      from: 960,
      to: 1127,
      lng: 114.3,
      lat: 34.8,
    };
    expect(isCapitalShownInYear(laterZhou, 959)).toBe(true);
    expect(isCapitalShownInYear(laterZhou, 960)).toBe(false);
    expect(isCapitalShownInYear(song, 960)).toBe(true);
    const index = {
      schema: 'territory-hand/1',
      range: [907, 1280],
      pieces: [],
      missing: [],
      capitals: [laterZhou, song],
      tribal: [],
      regimes: [
        { id: 'regime:later-zhou', name: '后周', start: 951, end: 960 },
        { id: 'regime:northern-song', name: '北宋', start: 960, end: 1127 },
      ],
    } as TerritoryIndex;
    const shown = visibleCapitals(index, 960);
    expect(shown.map((c) => c.id)).toEqual(['capital:northern-song-bianliang']);
    expect(shown[0]!.name).toBe('开封府（东京）');
  });
});

describe('@m1 TR-84 Liao Shangjing display overlay', () => {
  const shangjing = {
    id: 'capital:khitan-liao-lindong',
    regimeId: 'regime:khitan-liao',
    name: '上京临潢府',
    from: 938,
    to: 938,
    lng: 119.35664,
    lat: 43.95736,
  };

  it('@m1 yaml 938–938 (TR-96 split); reading layer shows 938, 960 and 1111, hides 937 and from 1120', () => {
    const record = loadCapitals().items.find(
      (item) => item.value.id === 'capital:khitan-liao-lindong',
    )?.value;
    expect(record).toBeDefined();
    expect(record!.from).toBe(938);
    expect(record!.to).toBe(938);
    expect(record!.lng).toBe(119.35664);
    expect(record!.lat).toBe(43.95736);
    expect(record!.confidence).toBe('low');
    expect(isCapitalShownInYear(record!, 960)).toBe(true);
    expect(isCapitalShownInYear(record!, 1111)).toBe(true);
    expect(isCapitalShownInYear(record!, 1119)).toBe(true);
    expect(isCapitalShownInYear(record!, 1120)).toBe(false);
    expect(isCapitalShownInYear(record!, 1121)).toBe(false);
    expect(isCapitalShownInYear(record!, 937)).toBe(false);
    expect(isCapitalShownInYear(record!, 938)).toBe(true);
  });

  it('@m1 visibleCapitals at 960 and 1111 includes 上京临潢府, not from 1120', () => {
    const index = {
      schema: 'territory-hand/1',
      range: [907, 1280],
      pieces: [],
      missing: [],
      capitals: [shangjing],
      tribal: [],
      regimes: [{ id: 'regime:khitan-liao', name: '契丹-辽', start: 907, end: 1125 }],
    } as TerritoryIndex;
    expect(visibleCapitals(index, 960).map((c) => [c.id, c.name])).toEqual([
      ['capital:khitan-liao-lindong', '上京临潢府'],
    ]);
    expect(visibleCapitals(index, 1111).map((c) => [c.id, c.name])).toEqual([
      ['capital:khitan-liao-lindong', '上京临潢府'],
    ]);
    expect(visibleCapitals(index, 1120)).toEqual([]);
  });
});

describe('@m1 TR-84 legend reading layer', () => {
  const index = {
    schema: 'territory-hand/1',
    range: [907, 1280],
    pieces: [
      { id: 'piece:liao', regimeId: 'regime:khitan-liao', vf: 1111, vt: 1111 },
      { id: 'piece:song', regimeId: 'regime:northern-song', vf: 1111, vt: 1111 },
      { id: 'piece:xia', regimeId: 'regime:western-xia', vf: 1111, vt: 1111 },
    ],
    missing: [],
    capitals: [
      {
        id: 'capital:later-dali-dali',
        regimeId: 'regime:later-dali',
        name: '大理城',
        from: 1096,
        to: 1254,
      },
      {
        id: 'capital:western-xia-yinchuan',
        regimeId: 'regime:western-xia',
        name: '兴庆府',
        from: 1038,
        to: 1227,
        lng: 106.2,
        lat: 38.5,
      },
    ],
    tribal: [{ id: 'tribal:empty', name: '不应出现', from: 907, to: 1279 }],
    regimes: [
      { id: 'regime:khitan-liao', name: '契丹-辽', start: 907, end: 1125 },
      { id: 'regime:northern-song', name: '北宋', start: 960, end: 1127 },
      { id: 'regime:western-xia', name: '西夏', start: 1038, end: 1227 },
      { id: 'regime:later-dali', name: '大理（后理）', start: 1096, end: 1254 },
      { id: 'regime:japan', name: '日本', start: 670, end: 1911 },
    ],
    borrows: [],
  } as unknown as TerritoryIndex;

  it('@m1 lists measured Liao, Song and Xia and not only borrowed regimes', () => {
    expect(paintedRegimes(index, 1111).map((item) => [item.regimeId, item.kind])).toEqual([
      ['regime:khitan-liao', 'measured'],
      ['regime:northern-song', 'measured'],
      ['regime:western-xia', 'measured'],
    ]);
    const html = renderToStaticMarkup(createElement(TerritoryLegend, { index, year: 1111 }));
    expect(html).toContain('实心为有依据，斜线为借 1111 谭图');
    expect(html).not.toContain('部族地区');
    expect(html).toContain(
      'data-testid="territory-legend-measured" data-regime-id="regime:khitan-liao"',
    );
    expect(html).toContain('data-regime-id="regime:northern-song"');
    expect(html).toContain('data-regime-id="regime:western-xia"');
    expect(html).toContain('本年无疆域数据（不是没有政权）');
    expect(html).toContain('大理（后理）：大理城');
    expect(html).toContain('周边');
    expect(html).toContain('日本');
    expect(html).toMatch(
      /data-testid="territory-legend-neighbors"[\s\S]*data-regime-id="regime:japan"/,
    );
    expect(html).not.toMatch(
      /data-testid="territory-legend-no-territory"[\s\S]*data-regime-id="regime:japan"/,
    );
    expect(html).toMatch(
      /data-testid="territory-legend-no-territory"[\s\S]*data-regime-id="regime:later-dali"/,
    );
    expect(html).not.toContain('林东镇');
    expect(html).not.toContain('大理市');
  });
});

describe('@m1 TR-84 legend neighbor grouping (1111 real data)', () => {
  it('@m1 REGIME_REGION matches labels.region in 907-1279.yaml', () => {
    const fromYaml: Record<string, string> = {};
    for (const { value } of loadRegimes().items) {
      const id = value.id;
      const labels = value.labels;
      if (typeof id !== 'string' || !labels || typeof labels !== 'object') continue;
      const region = (labels as { region?: unknown }).region;
      if (typeof region === 'string') fromYaml[id] = region;
    }
    expect(REGIME_REGION).toEqual(fromYaml);
  });

  it('@m1 1111 puts overseas, mobei, xiyu, 古格 and 交阯/安南 in 周边; 大理（后理） stays missing', () => {
    const regimes = loadRegimes().items.flatMap(({ value }) => {
      if (typeof value.id !== 'string' || typeof value.name !== 'string') return [];
      if (typeof value.start !== 'number' || typeof value.end !== 'number') return [];
      const labels = value.labels;
      const region =
        labels &&
        typeof labels === 'object' &&
        typeof (labels as { region?: unknown }).region === 'string'
          ? { labels: { region: (labels as { region: string }).region } }
          : {};
      return [{ id: value.id, name: value.name, start: value.start, end: value.end, ...region }];
    });
    const pieces = loadTerritoryPieces().items.flatMap(({ value }) => {
      const id = value.props.id;
      const regimeId = value.props.regimeId;
      const vf = value.props.vf;
      const vt = value.props.vt;
      if (typeof id !== 'string' || typeof regimeId !== 'string') return [];
      if (typeof vf !== 'number' || typeof vt !== 'number') return [];
      return [{ id, regimeId, vf, vt }];
    });
    const capitals = loadCapitals().items.map(({ value }) => ({
      id: value.id,
      regimeId: value.regimeId,
      name: value.name,
      from: value.from,
      to: value.to,
      lng: value.lng,
      lat: value.lat,
    }));
    const index = {
      schema: 'territory-hand/1',
      range: [907, 1280],
      pieces,
      missing: [],
      capitals,
      tribal: [],
      regimes,
      borrows: [],
    } as unknown as TerritoryIndex;
    expect(paintedRegimes(index, 1111).map((item) => [item.regimeId, item.name])).toEqual([
      ['regime:northern-song', '北宋'],
      ['regime:khitan-liao', '契丹-辽'],
      ['regime:western-xia', '西夏'],
    ]);
    const { neighbors, missing } = legendWithoutTerritoryGroups(index, 1111, displayCapitalName);
    expect(neighbors.map((item) => item.regimeId)).toEqual([
      'regime:guge',
      'regime:gaochang-uyghur',
      'regime:dai-viet',
      'regime:tatar',
      'regime:kereit',
      'regime:naiman',
      'regime:merkit',
      'regime:ongud',
      'regime:goryeo',
      'regime:japan',
      'regime:karakhanid',
    ]);
    expect(missing.map((item) => item.regimeId)).toEqual(['regime:later-dali']);
    expect(neighbors.map((item) => item.regimeName)).toEqual([
      '古格',
      '高昌回鹘',
      '交阯/安南',
      '塔塔儿',
      '克烈',
      '乃蛮',
      '蔑儿乞',
      '汪古',
      '高丽',
      '日本',
      '喀喇汗',
    ]);
    expect(missing.map((item) => item.regimeName)).toEqual(['大理（后理）']);
    const html = renderToStaticMarkup(createElement(TerritoryLegend, { index, year: 1111 }));
    expect(html).toContain('周边');
    expect(html).toContain('本年无疆域数据（不是没有政权）');
    expect(html).toContain('大理（后理）：大理城');
    const neighborsHtml = html.match(
      /data-testid="territory-legend-neighbors"[\s\S]*?(?=<div data-testid="territory-legend-no-territory"|$)/,
    )?.[0];
    const missingHtml = html.match(/data-testid="territory-legend-no-territory"[\s\S]*$/)?.[0];
    expect(neighborsHtml).toBeDefined();
    expect(missingHtml).toBeDefined();
    expect(neighborsHtml).toContain('data-regime-id="regime:guge"');
    expect(neighborsHtml).toContain('data-regime-id="regime:dai-viet"');
    expect(neighborsHtml).toContain('data-regime-id="regime:karakhanid"');
    expect(neighborsHtml).not.toContain('data-regime-id="regime:later-dali"');
    expect(missingHtml).toContain('data-regime-id="regime:later-dali"');
    expect(missingHtml).not.toContain('data-regime-id="regime:guge"');
    expect(missingHtml).not.toContain('data-regime-id="regime:dai-viet"');
    expect(missingHtml).not.toContain('data-regime-id="regime:japan"');
    expect(html).not.toContain('regime:mongol-yuan');
    expect(html).not.toContain('regime:jin');
  });

  it('@m1 mongol-yuan stays in 本年无疆域数据 despite region=mobei', () => {
    const index = {
      schema: 'territory-hand/1',
      range: [907, 1280],
      pieces: [],
      missing: [],
      capitals: [],
      tribal: [],
      regimes: [
        {
          id: 'regime:mongol-yuan',
          name: '大蒙古国/元',
          start: 1206,
          end: 1368,
          labels: { region: 'mobei' },
        },
        { id: 'regime:japan', name: '日本', start: 670, end: 1911, labels: { region: 'overseas' } },
        { id: 'regime:jin', name: '金', start: 1115, end: 1234, labels: { region: 'dongbei' } },
      ],
    } as unknown as TerritoryIndex;
    const { neighbors, missing } = legendWithoutTerritoryGroups(index, 1210);
    expect(neighbors.map((item) => item.regimeId)).toEqual(['regime:japan']);
    expect(missing.map((item) => item.regimeId)).toEqual(['regime:mongol-yuan', 'regime:jin']);
  });
});

describe('@m1 TR-101 legend key distinguishes CHGIS borrows', () => {
  const index = (source?: 'chgis') =>
    ({
      pieces: [],
      tribal: [],
      regimes: [{ id: 'regime:wuyue', name: '吴越', start: 907, end: 978 }],
      borrows: [
        {
          regimeId: 'regime:wuyue',
          tanYear: 907,
          years: [940],
          label: source === 'chgis' ? '借 907 CHGIS（非本年实测）' : '借 907 谭图（非本年实测）',
          ...(source === undefined ? {} : { source }),
        },
      ],
    }) as unknown as TerritoryIndex;

  it('@m1 a CHGIS borrow switches the key text and shows its own label', () => {
    const html = renderToStaticMarkup(
      createElement(TerritoryLegend, { index: index('chgis'), year: 940 }),
    );
    expect(html).toContain('实心为有依据，斜线为借图（谭图或 CHGIS 邻年面，非本年实测）');
    expect(html).not.toContain('实心为有依据，斜线为借 1111 谭图');
    expect(html).toContain('借 907 CHGIS（非本年实测）');
  });

  it('@m1 without CHGIS borrows the key text is byte-identical to before', () => {
    const html = renderToStaticMarkup(
      createElement(TerritoryLegend, { index: index(), year: 940 }),
    );
    expect(html).toContain('实心为有依据，斜线为借 1111 谭图');
    expect(html).not.toContain('CHGIS');
  });
});

describe('TR-120 capital points follow painted land, not closed yaml ends', () => {
  const allCapitals = loadCapitals().items.map(({ value }) => value);
  const byId = new Map(allCapitals.map((capital) => [capital.id, capital]));
  const index = {
    schema: 'territory-hand/1',
    range: [907, 1369],
    pieces: [],
    missing: [],
    capitals: allCapitals.map((capital) => ({
      id: capital.id,
      regimeId: capital.regimeId,
      name: capital.name,
      from: capital.from,
      to: capital.to,
      lng: capital.lng,
      lat: capital.lat,
    })),
    tribal: [],
    regimes: [],
  } as unknown as TerritoryIndex;

  function shownIds(year: number, regimeId?: string): string[] {
    return visibleCapitals(index, year)
      .filter((capital) => regimeId === undefined || capital.regimeId === regimeId)
      .map((capital) => capital.id)
      .sort();
  }

  function paintedByEntry(pieceId: string, regimeId: string, year: number): boolean {
    const entry = loadBorrowEntryYears().items.find(
      (item) => item.pieceId === pieceId && item.regimeId === regimeId,
    );
    expect(entry, `${regimeId} ${pieceId}`).toBeDefined();
    if (year < entry!.from) return false;
    return entry!.to === undefined || year < entry!.to;
  }

  it('keeps yaml windows closed, including 临安 1138–1276', () => {
    const linan = byId.get('capital:southern-song-linan');
    expect(linan).toMatchObject({ from: 1138, to: 1276, name: '临安府' });
    expect(isCapitalShownInYear(linan!, 1276)).toBe(false);
  });

  it('1275 still shows the Southern Song Lin’an point on a Song face; 1276 hides the point on a Yuan face', () => {
    const hangzhou = 'piece:northern-song-tan-lz-hangzhou-1111';
    expect(paintedByEntry(hangzhou, 'regime:southern-song', 1275)).toBe(true);
    expect(paintedByEntry(hangzhou, 'regime:mongol-yuan', 1275)).toBe(false);
    expect(shownIds(1275)).toContain('capital:southern-song-linan');
    expect(isCapitalShownInYear(byId.get('capital:southern-song-linan')!, 1275, allCapitals)).toBe(
      true,
    );
    expect(paintedByEntry(hangzhou, 'regime:southern-song', 1276)).toBe(false);
    expect(paintedByEntry(hangzhou, 'regime:mongol-yuan', 1276)).toBe(true);
    expect(shownIds(1276)).not.toContain('capital:southern-song-linan');
    expect(isCapitalShownInYear(byId.get('capital:southern-song-linan')!, 1276, allCapitals)).toBe(
      false,
    );
    expect(hiddenCapitalIds(1276, allCapitals)).toContain('capital:southern-song-linan');
  });

  it('hides every audited capital whose painted site already belongs to another regime', () => {
    expect(CAPITALS_HIDDEN_WHEN_SITE_REPAINTED).toEqual({
      'capital:later-zhou-kaifeng': [960],
      'capital:jingnan-jiangling': [963],
      'capital:southern-han-guangzhou': [971],
      'capital:southern-tang-nanjing': [975],
      'capital:wuyue-hangzhou': [978],
      'capital:northern-han-taiyuan': [979],
      'capital:jin-zhongdu': [1214],
      'capital:western-xia-yinchuan': [1227],
      'capital:later-dali-dali': [1254],
      'capital:southern-song-linan': [1276],
    });
    const previousYear: Record<string, number> = {
      'capital:later-zhou-kaifeng': 959,
      'capital:jingnan-jiangling': 962,
      'capital:southern-han-guangzhou': 970,
      'capital:southern-tang-nanjing': 974,
      'capital:wuyue-hangzhou': 977,
      'capital:northern-han-taiyuan': 978,
      'capital:jin-zhongdu': 1210,
      'capital:western-xia-yinchuan': 1226,
      'capital:later-dali-dali': 1253,
      'capital:southern-song-linan': 1275,
    };
    for (const [id, years] of Object.entries(CAPITALS_HIDDEN_WHEN_SITE_REPAINTED)) {
      const capital = byId.get(id)!;
      expect(isCapitalShownInYear(capital, previousYear[id]!, allCapitals), `${id} previous`).toBe(
        true,
      );
      for (const year of years) {
        expect(isCapitalShownInYear(capital, year, allCapitals), `${id} ${year}`).toBe(false);
        expect(shownIds(year)).not.toContain(id);
      }
    }
    // 1210–1213 still show Zhongdu (circuit-face first loss is not the fall of the city).
    // 1214 hides Zhongdu after the southward move and shows only Kaifeng.
    expect(shownIds(1210, 'regime:jin')).toEqual(['capital:jin-zhongdu']);
    expect(shownIds(1211, 'regime:jin')).toEqual(['capital:jin-zhongdu']);
    expect(shownIds(1212, 'regime:jin')).toEqual(['capital:jin-zhongdu']);
    expect(shownIds(1213, 'regime:jin')).toEqual(['capital:jin-zhongdu']);
    expect(shownIds(1214, 'regime:jin')).toEqual(['capital:jin-kaifeng-fu']);
  });

  it('does not hide capitals in missing-data years, and keeps handover / coexistence rules', () => {
    expect(isCapitalShownInYear(byId.get('capital:western-xia-yinchuan')!, 1226, allCapitals)).toBe(
      true,
    );
    expect(
      isCapitalShownInYear(byId.get('capital:northern-song-bianliang')!, 1127, allCapitals),
    ).toBe(true);
    expect(
      isCapitalShownInYear(byId.get('capital:western-liao-balasagun')!, 1218, allCapitals),
    ).toBe(true);
    expect(isCapitalShownInYear(byId.get('capital:jin-huining')!, 1115, allCapitals)).toBe(true);
    expect(isCapitalShownInYear(byId.get('capital:later-zhou-kaifeng')!, 960, allCapitals)).toBe(
      false,
    );
    expect(shownIds(960, 'regime:northern-song')).toEqual(['capital:northern-song-bianliang']);
    expect(shownIds(1153, 'regime:jin')).toEqual(['capital:jin-zhongdu']);
    expect(shownIds(1138, 'regime:southern-song')).toEqual(['capital:southern-song-linan']);
  });
});
