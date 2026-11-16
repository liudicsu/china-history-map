import { describe, expect, it } from 'vitest';
import {
  paintedRegimes,
  regimesWithoutTerritory,
  type TerritoryIndex,
} from '../../src/map/territory';

// Classification counterexamples only. Real source counts/years are separately checked in release UI.
function index(): TerritoryIndex {
  return {
    schema: 'territory-hand/1',
    range: [907, 1368],
    pieces: [],
    missing: [],
    capitals: [],
    tribal: [],
    regimes: [
      { id: 'regime:ming', name: '明', start: 1368, end: 1644 },
      { id: 'regime:khitan-liao', name: '契丹-辽', start: 907, end: 1125 },
      { id: 'regime:jin', name: '金', start: 1115, end: 1234 },
    ],
    borrows: [
      {
        regimeId: 'regime:khitan-liao',
        tanYear: 1111,
        years: [],
        label: '借图',
        windows: [{ from: 1115, to: 1121, label: '借图' }],
      },
      {
        regimeId: 'regime:jin',
        tanYear: 1111,
        years: [],
        label: '借 1111 谭图（非本年实测）',
        windows: [{ from: 1165, to: 1205, label: '借 1111 谭图（非本年实测）' }],
      },
    ],
  };
}

describe('TR110 honest missing-versus-partial-borrowed classification', () => {
  it('Ming exists without a face at 1368, not before its start', () => {
    const data = index();
    expect(regimesWithoutTerritory(data, 1368).map((row) => row.regimeId)).toContain('regime:ming');
    expect(regimesWithoutTerritory(data, 1367).map((row) => row.regimeId)).not.toContain(
      'regime:ming',
    );
    expect(paintedRegimes(data, 1368)).toEqual([]);
  });
  it.each([1122, 1123, 1124, 1125])(
    'Liao is missing in %i, but not borrowed after the window',
    (year) => {
      const data = index();
      expect(regimesWithoutTerritory(data, year).map((row) => row.regimeId)).toContain(
        'regime:khitan-liao',
      );
      expect(paintedRegimes(data, year).some((row) => row.regimeId === 'regime:khitan-liao')).toBe(
        false,
      );
      expect(
        regimesWithoutTerritory(data, 1121).some((row) => row.regimeId === 'regime:khitan-liao'),
      ).toBe(false);
      expect(
        regimesWithoutTerritory(data, 1126).some((row) => row.regimeId === 'regime:khitan-liao'),
      ).toBe(false);
    },
  );
  it('a partial Jin borrow cannot be called wholly missing or actual-year measured', () => {
    const data = index();
    expect(paintedRegimes(data, 1200).find((row) => row.regimeId === 'regime:jin')).toMatchObject({
      kind: 'borrowed',
      label: '借 1111 谭图（非本年实测）',
    });
    expect(regimesWithoutTerritory(data, 1200).some((row) => row.regimeId === 'regime:jin')).toBe(
      false,
    );
    data.borrows = [];
    expect(regimesWithoutTerritory(data, 1200).some((row) => row.regimeId === 'regime:jin')).toBe(
      true,
    );
  });
});
