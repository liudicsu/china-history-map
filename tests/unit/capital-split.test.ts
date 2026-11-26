import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT_DIR } from '../../scripts/lib/io';
import { loadCapitals, loadPlaces, loadRegimes } from '../../scripts/lib/regimes';
import {
  CAPITAL_COORD_NOTE,
  JIN_ZHONGDU_CIRCUIT_FACE_NOTE,
  capitalHoverLines,
  isCapitalShownInYear,
  visibleCapitals,
} from '../../src/map/capital-display';
import {
  capitalFilter,
  hiddenCapitalIds,
  missingFilter,
  sameRegimeSupersededCapitalIds,
  type TerritoryIndex,
} from '../../src/map/territory';

/** TR-96：都城按时称拆窗与同政权单点。 */
const capitals = loadCapitals().items.map((item) => item.value);
const byId = new Map(capitals.map((capital) => [capital.id, capital]));
const WIKISOURCE_DIR = join(ROOT_DIR, 'data-raw', 'wikisource');

function realIndex(): TerritoryIndex {
  return {
    schema: 'territory-hand/1',
    range: [907, 1369],
    pieces: [],
    missing: [],
    capitals: capitals.map((capital) => ({
      id: capital.id,
      regimeId: capital.regimeId,
      name: capital.name,
      from: capital.from,
      to: capital.to,
      lng: capital.lng,
      lat: capital.lat,
      ...(capital.modernName === undefined ? {} : { modernName: capital.modernName }),
    })),
    tribal: [],
    regimes: [],
  } as unknown as TerritoryIndex;
}

function shownName(regimeId: string, year: number): string[] {
  return visibleCapitals(realIndex(), year)
    .filter((capital) => capital.regimeId === regimeId)
    .map((capital) => capital.name);
}

function window(id: string): [number, number] {
  const capital = byId.get(id);
  expect(capital, id).toBeDefined();
  return [capital!.from, capital!.to];
}

describe('@m1 TR-96 ① split windows by period name', () => {
  it('@m1 辽 918–937 皇都, 938 起 上京临潢府（辽史·卷37）', () => {
    expect(window('capital:khitan-liao-huangdu')).toEqual([918, 937]);
    expect(window('capital:khitan-liao-lindong')).toEqual([938, 938]);
    expect(byId.get('capital:khitan-liao-huangdu')!.name).toBe('皇都');
    expect(shownName('regime:khitan-liao', 917)).toEqual([]);
    expect(shownName('regime:khitan-liao', 918)).toEqual(['皇都']);
    expect(shownName('regime:khitan-liao', 937)).toEqual(['皇都']);
    expect(shownName('regime:khitan-liao', 938)).toEqual(['上京临潢府']);
    expect(shownName('regime:khitan-liao', 1111)).toEqual(['上京临潢府']);
    expect(shownName('regime:khitan-liao', 1120)).toEqual([]);
    expect(JSON.stringify(capitalFilter(937))).not.toContain('capital:khitan-liao-lindong');
  });

  it('@m1 楚 907–926 潭州, 927 起 长沙府（新五代史·卷66 天成二年）', () => {
    expect(window('capital:chu-ma-tanzhou')).toEqual([907, 926]);
    expect(window('capital:chu-ma-changsha')).toEqual([927, 951]);
    expect(shownName('regime:chu-ma', 926)).toEqual(['潭州']);
    expect(shownName('regime:chu-ma', 927)).toEqual(['长沙府']);
    expect(shownName('regime:chu-ma', 951)).toEqual(['长沙府']);
  });

  it('@m1 西夏 stays 兴庆府 (中兴府 rename year not found); 南唐 adds no 洪州 point', () => {
    expect(window('capital:western-xia-yinchuan')).toEqual([1038, 1227]);
    expect(shownName('regime:western-xia', 1226)).toEqual(['兴庆府']);
    expect(shownName('regime:southern-tang', 961)).toEqual(['江宁府']);
    expect(capitals.filter((capital) => capital.regimeId === 'regime:southern-tang')).toHaveLength(
      1,
    );
  });

  it('@m1 split windows are registered in 907-1279.yaml one-to-one', () => {
    const regimes = new Map(loadRegimes().items.map(({ value }) => [value.id, value]));
    const entries = (id: string) =>
      (regimes.get(id)?.capitals as { settlementId: string; from: number; to: number }[]).map(
        (entry) => [entry.settlementId, entry.from, entry.to],
      );
    expect(entries('regime:khitan-liao')).toEqual([
      ['settlement:lindong', 918, 937],
      ['settlement:lindong', 938, 938],
    ]);
    expect(entries('regime:chu-ma')).toEqual([
      ['settlement:changsha', 907, 926],
      ['settlement:changsha', 927, 951],
    ]);
    expect(entries('regime:wu-yang')).toEqual([['settlement:yangzhou', 902, 937]]);
    expect(entries('regime:western-liao')).toEqual([['settlement:balasagun', 1134, 1218]]);
  });
});

describe('@m1 TR-96 ② 杨吴 only 扬州', () => {
  it('@m1 金陵 933–937 window is gone; 扬州 902–937 is the only 杨吴 capital', () => {
    expect(byId.has('capital:wu-yang-nanjing')).toBe(false);
    expect(
      capitals.filter((capital) => capital.regimeId === 'regime:wu-yang').map((c) => c.id),
    ).toEqual(['capital:wu-yang-yangzhou']);
    expect(window('capital:wu-yang-yangzhou')).toEqual([902, 937]);
    expect(byId.get('capital:wu-yang-yangzhou')!.name).toBe('扬州');
    expect(byId.get('capital:wu-yang-yangzhou')!.note).toContain('待核时称');
    for (const year of [933, 935, 937]) {
      expect(shownName('regime:wu-yang', year), String(year)).toEqual(['扬州']);
    }
    expect(hiddenCapitalIds(937, realIndex().capitals)).toEqual([]);
  });
});

describe('@m1 TR-96 ③ 西辽 from 康国元年', () => {
  it('@m1 虎思斡耳朵 starts 1134; no point 1124–1133', () => {
    expect(window('capital:western-liao-balasagun')).toEqual([1134, 1218]);
    expect(shownName('regime:western-liao', 1124)).toEqual([]);
    expect(shownName('regime:western-liao', 1133)).toEqual([]);
    expect(shownName('regime:western-liao', 1134)).toEqual(['虎思斡耳朵']);
  });
});

describe('@m1 TR-96 / TR-111 same-regime capitals: transfer year vs long coexistence', () => {
  it('@m1 generic rule: a one-year transfer keeps only the later window that year', () => {
    const fixture = [
      { id: 'capital:a-old', regimeId: 'regime:a', from: 900, to: 910 },
      { id: 'capital:a-new', regimeId: 'regime:a', from: 910, to: 920 },
      { id: 'capital:b', regimeId: 'regime:b', from: 905, to: 915 },
    ];
    expect(sameRegimeSupersededCapitalIds(fixture, 909)).toEqual([]);
    expect(sameRegimeSupersededCapitalIds(fixture, 910)).toEqual(['capital:a-old']);
    expect(sameRegimeSupersededCapitalIds(fixture, 911)).toEqual([]);
    const old = { ...fixture[0]!, name: '旧' };
    expect(isCapitalShownInYear(old, 910, [old, { ...fixture[1]!, name: '新' }])).toBe(false);
    expect(isCapitalShownInYear(old, 909, [old, { ...fixture[1]!, name: '新' }])).toBe(true);
  });

  it('@m1 TR-111 long coexistence is not reduced to the later-starting capital', () => {
    const shangdu = {
      id: 'capital:example-shangdu',
      regimeId: 'regime:example',
      from: 1263,
      to: 1358,
      name: '上都',
    };
    const dadu = {
      id: 'capital:example-dadu',
      regimeId: 'regime:example',
      from: 1272,
      to: 1368,
      name: '大都',
    };
    const peers = [shangdu, dadu];
    expect(sameRegimeSupersededCapitalIds(peers, 1263)).toEqual([]);
    expect(sameRegimeSupersededCapitalIds(peers, 1271)).toEqual([]);
    expect(sameRegimeSupersededCapitalIds(peers, 1272)).toEqual([]);
    expect(sameRegimeSupersededCapitalIds(peers, 1358)).toEqual([]);
    expect(sameRegimeSupersededCapitalIds(peers, 1359)).toEqual([]);
    for (const year of [1272, 1300, 1358]) {
      expect(isCapitalShownInYear(shangdu, year, peers), String(year)).toBe(true);
      expect(isCapitalShownInYear(dadu, year, peers), String(year)).toBe(true);
    }
    expect(isCapitalShownInYear(shangdu, 1271, peers)).toBe(true);
    expect(isCapitalShownInYear(dadu, 1271, peers)).toBe(false);
    expect(isCapitalShownInYear(shangdu, 1359, peers)).toBe(false);
    expect(isCapitalShownInYear(dadu, 1359, peers)).toBe(true);
    // These years are a fixture for the display rule only, not a claim about attested Yuan windows.
  });

  it('@m1 迁都之年只画迁后都城（904、1138、1153、1214）', () => {
    const index = realIndex();
    const regimeNames = (regimeId: string, year: number) =>
      visibleCapitals(index, year)
        .filter((capital) => capital.regimeId === regimeId)
        .map((capital) => capital.id);
    expect(regimeNames('regime:tang', 904)).toEqual(['capital:tang-luoyang']);
    expect(regimeNames('regime:southern-song', 1138)).toEqual(['capital:southern-song-linan']);
    expect(regimeNames('regime:jin', 1153)).toEqual(['capital:jin-zhongdu']);
    expect(regimeNames('regime:jin', 1214)).toEqual(['capital:jin-kaifeng-fu']);
    expect(hiddenCapitalIds(1153, index.capitals)).toEqual(['capital:jin-huining']);
    expect(JSON.stringify(capitalFilter(1214, index.capitals))).toContain(
      JSON.stringify(['!=', ['get', 'id'], 'capital:jin-zhongdu']),
    );
    expect(JSON.stringify(missingFilter(1138, index.capitals))).toContain(
      JSON.stringify(['!=', ['get', 'capitalId'], 'capital:southern-song-jiankang']),
    );
  });

  it('@m1 published data still has only one-year transfers, no long-overlap pair yet', () => {
    const index = realIndex();
    const overlaps: string[] = [];
    const capitals = index.capitals;
    for (let i = 0; i < capitals.length; i += 1) {
      for (let j = i + 1; j < capitals.length; j += 1) {
        const left = capitals[i]!;
        const right = capitals[j]!;
        if (left.regimeId !== right.regimeId) continue;
        const from = Math.max(left.from, right.from);
        const to = Math.min(left.to, right.to);
        if (from > to) continue;
        const transfer = (left.to === right.from || right.to === left.from) && from === to;
        overlaps.push(
          `${left.id} ${left.from}-${left.to} | ${right.id} ${right.from}-${right.to} ${transfer ? 'transfer' : 'long'}`,
        );
        expect({ pair: overlaps[overlaps.length - 1], transfer, from, to }).toMatchObject({
          transfer: true,
        });
      }
    }
    expect(overlaps.length).toBeGreaterThan(0);
    // No 和林 / 上都 / 大都 points are registered; display can show coexistence, data windows are still missing.
    expect(capitals.some((capital) => /和林|上都|大都/.test(capital.name))).toBe(false);
    for (let year = 900; year <= 1368; year += 1) {
      const seen = new Map<string, string>();
      for (const capital of visibleCapitals(index, year)) {
        expect(seen.get(capital.regimeId), `${year} ${capital.regimeId} ${capital.id}`).toBe(
          undefined,
        );
        seen.set(capital.regimeId, capital.id);
      }
    }
  });
});

describe('@m1 TR-96 ⑤ hover / click note', () => {
  it('@m1 every capital has a modernName note starting with 今', () => {
    for (const capital of capitals) {
      expect(capital.modernName ?? '', capital.id).toMatch(/^今/);
    }
  });

  it('@m1 hover lines show the period name, 今址近似 and the modern name', () => {
    expect(capitalHoverLines({ name: '皇都', modernName: '今内蒙古巴林左旗林东镇南' })).toEqual([
      '皇都',
      '今址近似（今内蒙古巴林左旗林东镇南）',
    ]);
    expect(capitalHoverLines({ name: '扬州' })).toEqual(['扬州', CAPITAL_COORD_NOTE]);
    const shown = visibleCapitals(realIndex(), 960).find(
      (capital) => capital.id === 'capital:northern-song-bianliang',
    );
    expect(capitalHoverLines(shown!)).toEqual(['开封府（东京）', '今址近似（今河南开封市）']);
    const zhongdu = {
      id: 'capital:jin-zhongdu',
      name: '中都（大兴府）',
      modernName: '今北京市西南',
    };
    expect(capitalHoverLines(zhongdu, 1211)).toEqual([
      '中都（大兴府）',
      '今址近似（今北京市西南）',
      JIN_ZHONGDU_CIRCUIT_FACE_NOTE,
    ]);
    expect(capitalHoverLines(zhongdu, 1213)).toContain(JIN_ZHONGDU_CIRCUIT_FACE_NOTE);
    expect(capitalHoverLines(zhongdu, 1210)).toEqual([
      '中都（大兴府）',
      '今址近似（今北京市西南）',
    ]);
    expect(capitalHoverLines(zhongdu, 1214)).not.toContain(JIN_ZHONGDU_CIRCUIT_FACE_NOTE);
    expect(capitalHoverLines({ name: '中都（大兴府）', modernName: '今北京市西南' })).not.toContain(
      JIN_ZHONGDU_CIRCUIT_FACE_NOTE,
    );
  });
});

describe('@m1 TR-96 ⑦ places wording', () => {
  const places = new Map(loadPlaces().items.map(({ value }) => [value.id, value]));
  const names = (id: string) =>
    places.get(id)!.names.map((segment) => [segment.name, segment.from, segment.to]);

  it('@m1 places name periods follow the capital wording', () => {
    expect(names('settlement:lindong')).toEqual([
      ['皇都', 918, 937],
      ['上京临潢府', 938, 1119],
    ]);
    expect(names('settlement:changsha')).toEqual([
      ['潭州', 907, 926],
      ['长沙府', 927, 951],
    ]);
    expect(names('settlement:dali')).toEqual([
      ['大理城', 937, 1094],
      ['大理城', 1096, 1254],
    ]);
    expect(names('settlement:kaifeng').map(([name]) => name)).toContain('开封府（东京）');
    expect(names('settlement:kaifeng').map(([name]) => name)).not.toContain('东京（开封府）');
    // TR-99：937 只留江宁府（金陵府收为 920–936），补北宋昇州 976–1017、江宁府 1127–1128。
    expect(names('settlement:nanjing')).toEqual([
      ['金陵府', 920, 936],
      ['江宁府', 937, 975],
      ['昇州', 976, 1017],
      ['江宁府', 1127, 1128],
      ['建康府', 1129, 1279],
    ]);
    expect(names('settlement:yangzhou')).toEqual([['扬州', 902, 937]]);
    expect(names('settlement:balasagun')).toEqual([['虎思斡耳朵', 1134, 1218]]);
  });

  it.skipIf(!existsSync(WIKISOURCE_DIR))(
    '@m1 every place-name quote is found verbatim in the frozen page after stripping -{x}-',
    () => {
      for (const place of places.values()) {
        for (const segment of place.names) {
          for (const source of segment.sources) {
            if (source.kind !== 'primary' || typeof source.quote !== 'string') continue;
            const [book, chapter] = String(source.locator).split('·');
            const text = readFileSync(
              join(WIKISOURCE_DIR, book!, `${chapter!}.txt`),
              'utf8',
            ).replace(/-\{([^}]*)\}-/g, '$1');
            expect(text.includes(source.quote), `${place.id} ${source.quote}`).toBe(true);
          }
        }
      }
    },
  );
});
