const STEMS = '甲乙丙丁戊己庚辛壬癸';
const BRANCHES = '子丑寅卯辰巳午未申酉戌亥';
const DIGITS = '零一二三四五六七八九';
const SMALL_UNITS = ['', '十', '百', '千'];

function modulo(value: number, divisor: number): number {
  return ((value % divisor) + divisor) % divisor;
}

function assertYear(year: number): void {
  if (!Number.isInteger(year)) throw new Error(`无效的年份：${year}`);
  if (year === 0) throw new Error('历史纪年没有 0 年');
}

export function toAstro(year: number): number {
  assertYear(year);
  return year < 0 ? year + 1 : year;
}

export function fromAstro(astro: number): number {
  if (!Number.isInteger(astro)) throw new Error(`无效的天文纪年：${astro}`);
  return astro <= 0 ? astro - 1 : astro;
}

export function formatYear(year: number, style: 'cn' | 'bc' = 'cn'): string {
  assertYear(year);
  if (style === 'bc') return year < 0 ? `BC ${-year}` : `AD ${year}`;
  return year < 0 ? `前${-year}年` : `${year}年`;
}

export function ganzhi(year: number): string {
  const astro = toAstro(year);
  return `${STEMS[modulo(astro - 4, 10)]}${BRANCHES[modulo(astro - 4, 12)]}`;
}

function belowTenThousand(value: number): string {
  if (value < 10) return DIGITS[value] ?? '';

  let result = '';
  let pendingZero = false;

  for (let place = 3; place >= 0; place -= 1) {
    const digit = Math.floor(value / 10 ** place) % 10;
    if (digit === 0) {
      if (result.length > 0) pendingZero = true;
      continue;
    }
    if (pendingZero) {
      result += '零';
      pendingZero = false;
    }
    if (place === 1 && digit === 1 && result.length === 0) result += '十';
    else result += `${DIGITS[digit] ?? ''}${SMALL_UNITS[place] ?? ''}`;
  }

  return result;
}

export function ordinalCn(value: number): string {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`无效的序数：${value}`);
  }
  if (value === 1) return '元';
  if (value < 10000) return belowTenThousand(value);

  if (value < 100000000) {
    const high = Math.floor(value / 10000);
    const low = value % 10000;
    return `${belowTenThousand(high)}万${low === 0 ? '' : `${low < 1000 ? '零' : ''}${belowTenThousand(low)}`}`;
  }

  const high = Math.floor(value / 100000000);
  const low = value % 100000000;
  if (low === 0) return `${belowTenThousand(high)}亿`;
  const lowText = low < 1000 ? `零${belowTenThousand(low)}` : belowTenThousand(low);
  return `${belowTenThousand(high)}亿${lowText}`;
}

const DIGIT_VALUES: Record<string, number> = {
  零: 0,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};

const UNIT_VALUES: Record<string, number> = {
  十: 10,
  百: 100,
  千: 1000,
  万: 10000,
  亿: 100000000,
};

export function parseOrdinalCn(text: string): number | null {
  const value = text.trim();
  if (value === '元') return 1;
  if (value.length === 0) return null;

  let total = 0;
  let section = 0;
  let digit = 0;
  let sawCharacter = false;

  for (const character of value) {
    if (Object.hasOwn(DIGIT_VALUES, character)) {
      digit = DIGIT_VALUES[character] ?? 0;
      sawCharacter = true;
      continue;
    }

    const unit = UNIT_VALUES[character];
    if (unit === undefined) return null;
    sawCharacter = true;

    if (unit >= 10000) {
      section += digit;
      if (section === 0) section = 1;
      total += section * unit;
      section = 0;
      digit = 0;
    } else {
      if (digit === 0) digit = 1;
      section += digit * unit;
      digit = 0;
    }
  }

  if (!sawCharacter) return null;
  const result = total + section + digit;
  return result > 0 ? result : null;
}
