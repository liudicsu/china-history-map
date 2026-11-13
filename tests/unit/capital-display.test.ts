import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  displayCapitalName,
  isCapitalShownInYear,
  visibleCapitals,
} from '../../src/map/capital-display';
import { TerritoryLegend } from '../../src/map/TerritoryLegend';
import { paintedRegimes, type TerritoryIndex } from '../../src/map/territory';

describe('@m1 TR-84 capital period names', () => {
  it('@m1 maps modern names to 时称 by id and by name fallback', () => {
    expect(displayCapitalName({ id: 'capital:khitan-liao-lindong', name: '林东镇' })).toBe(
      '上京临潢府',
    );
    expect(displayCapitalName({ id: 'capital:western-xia-yinchuan', name: '銀川市' })).toBe(
      '兴庆府',
    );
    expect(displayCapitalName({ id: 'capital:unknown-dali', name: '大理市' })).toBe('太和城');
    expect(displayCapitalName({ id: 'capital:wuyue-hangzhou', name: '杭州市' })).toBe('西府杭州');
    expect(displayCapitalName({ id: 'capital:northern-song-bianliang', name: '汴梁' })).toBe(
      '汴梁',
    );
    expect(displayCapitalName({ id: 'capital:jin-huining', name: '會寧府' })).toBe('會寧府');
  });

  it('@m1 960 shows the Northern Song Kaifeng point and hides Later Zhou', () => {
    const laterZhou = {
      id: 'capital:later-zhou-kaifeng',
      regimeId: 'regime:later-zhou',
      name: '開封市',
      from: 951,
      to: 960,
      lng: 114.3,
      lat: 34.8,
    };
    const song = {
      id: 'capital:northern-song-bianliang',
      regimeId: 'regime:northern-song',
      name: '汴梁',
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
    expect(shown[0]!.name).toBe('汴梁');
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
        name: '大理市',
        from: 1096,
        to: 1254,
      },
      {
        id: 'capital:western-xia-yinchuan',
        regimeId: 'regime:western-xia',
        name: '銀川市',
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
    expect(html).toContain('大理（后理）：太和城');
    expect(html).toContain('日本');
    expect(html).not.toContain('林东镇');
    expect(html).not.toContain('大理市');
  });
});
