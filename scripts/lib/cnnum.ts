/**
 * Parse traditional Chinese integers as used in 正史 / 九域志户口 (万/千/百/十).
 * 宁缺毋滥: return null on empty or unparseable.
 */
const DIGIT: Record<string, number> = {
  零: 0,
  〇: 0,
  '○': 0,
  一: 1,
  二: 2,
  两: 2,
  兩: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};

const UNIT: Record<string, number> = {
  十: 10,
  百: 100,
  千: 1000,
  万: 10000,
  萬: 10000,
};

export function parseCnInt(raw: string): number | null {
  const s = raw.replace(/[，,\s]/g, '').trim();
  if (!s) return null;
  if (/^\d+$/.test(s)) return Number(s);

  let total = 0;
  let section = 0;
  let number = 0;
  let seen = false;

  for (const ch of s) {
    if (ch in DIGIT) {
      number = DIGIT[ch]!;
      seen = true;
      continue;
    }
    if (ch === '十' || ch === '百' || ch === '千') {
      const unit = UNIT[ch]!;
      section += (number === 0 && ch === '十' ? 1 : number) * unit;
      number = 0;
      seen = true;
      continue;
    }
    if (ch === '万' || ch === '萬') {
      section += number;
      total += (section === 0 && number === 0 ? 1 : section) * 10000;
      section = 0;
      number = 0;
      seen = true;
      continue;
    }
    return null;
  }
  total += section + number;
  return seen ? total : null;
}

export function parseCnIntOrThrow(raw: string, ctx: string): number {
  const n = parseCnInt(raw);
  if (n === null) throw new Error(`cnnum: cannot parse «${raw}» (${ctx})`);
  return n;
}
