import { describe, expect, it } from 'vitest';
import { parseCnInt } from '../../scripts/lib/cnnum';

describe('cnnum @m5', () => {
  it('parses 万/千 compounds used in hukou', () => {
    expect(parseCnInt('一十八萬三千七百七十')).toBe(183770);
    expect(parseCnInt('九萬五千一百五十八')).toBe(95158);
    expect(parseCnInt('二千二十六萬四千三百七')).toBe(20264307);
  });
  it('returns null on garbage rather than inventing', () => {
    expect(parseCnInt('和一萬')).toBeNull();
    expect(parseCnInt('')).toBeNull();
  });
});
