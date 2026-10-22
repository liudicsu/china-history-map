import { describe, expect, it } from 'vitest';
import {
  containsTaiwanCountryName,
  isSimplifiedZh,
  normalizeNameForMatch,
  toSimplifiedZh,
} from '../../scripts/lib/zh';

describe('zh', () => {
  it('toSimplifiedZh converts traditional variants to simplified', () => {
    expect(toSimplifiedZh('澳屬印度洋領地')).toBe('澳属印度洋领地');
    expect(toSimplifiedZh('臺灣')).toBe('台湾');
    expect(toSimplifiedZh('中華民國')).toBe('中华民国');
  });

  it('toSimplifiedZh leaves an already-simplified string unchanged', () => {
    expect(toSimplifiedZh('广东省')).toBe('广东省');
    expect(toSimplifiedZh('中国')).toBe('中国');
  });

  it('toSimplifiedZh leaves simplified strings containing 著/显 unchanged', () => {
    expect(toSimplifiedZh('显著')).toBe('显著');
    expect(toSimplifiedZh('著名')).toBe('著名');
    expect(isSimplifiedZh('显著')).toBe(true);
    expect(isSimplifiedZh('著名')).toBe(true);
  });

  it('isSimplifiedZh is true only when the string is already simplified', () => {
    expect(isSimplifiedZh('广东省')).toBe(true);
    expect(isSimplifiedZh('台湾省')).toBe(true);
    expect(isSimplifiedZh('廣東省')).toBe(false);
    expect(isSimplifiedZh('臺灣')).toBe(false);
  });

  it('normalizeNameForMatch simplifies, lower-cases and maps 臺 to 台', () => {
    expect(normalizeNameForMatch('臺灣')).toBe('台湾');
    expect(normalizeNameForMatch('中華民國 ROC')).toBe('中华民国 roc');
    expect(normalizeNameForMatch('臺灣省')).toBe('台湾省');
  });

  it('normalizeNameForMatch collapses whitespace runs to one space', () => {
    expect(normalizeNameForMatch('臺灣   ROC')).toBe('台湾 roc');
    expect(normalizeNameForMatch('中華　民國')).toBe('中华 民国');
  });

  it('containsTaiwanCountryName flags Taiwan-as-country expressions', () => {
    expect(containsTaiwanCountryName('台湾')).toBe(true);
    expect(containsTaiwanCountryName('臺灣')).toBe(true);
    expect(containsTaiwanCountryName('中华民国')).toBe(true);
    expect(containsTaiwanCountryName('中華民國')).toBe(true);
    expect(containsTaiwanCountryName('中华台北')).toBe(true);
    expect(containsTaiwanCountryName('中華台北')).toBe(true);
    expect(containsTaiwanCountryName('Taiwan')).toBe(true);
    expect(containsTaiwanCountryName('ＴＡＩＷＡＮ')).toBe(true);
    expect(containsTaiwanCountryName('TWN')).toBe(true);
    expect(containsTaiwanCountryName('ＲＯＣ')).toBe(true);
    expect(containsTaiwanCountryName('R.O.C.')).toBe(true);
    expect(containsTaiwanCountryName('T.W.N.')).toBe(true);
    expect(containsTaiwanCountryName('Republic of China')).toBe(true);
    expect(containsTaiwanCountryName('Formosa')).toBe(true);
    expect(containsTaiwanCountryName('Chinese Taipei')).toBe(true);
  });

  it('containsTaiwanCountryName does not exempt 台湾省 (exemption lives in the validator)', () => {
    expect(containsTaiwanCountryName('台湾省')).toBe(true);
  });

  it('containsTaiwanCountryName leaves Morocco / CN-TW alone', () => {
    expect(containsTaiwanCountryName('Morocco')).toBe(false);
    expect(containsTaiwanCountryName('摩洛哥')).toBe(false);
    expect(containsTaiwanCountryName('CN-TW')).toBe(false);
  });
});
