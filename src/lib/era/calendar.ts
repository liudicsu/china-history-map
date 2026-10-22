export interface CalendarDate {
  year: number;
  month: number;
  day: number;
  calendar: 'julian' | 'gregorian';
}

const GREGORIAN_START_JDN = 2299161;

function positiveModulo(value: number, divisor: number): number {
  return ((value % divisor) + divisor) % divisor;
}

function floorDivide(value: number, divisor: number): number {
  return Math.floor(value / divisor);
}

export function jdnToDate(jdn: number): CalendarDate {
  if (!Number.isFinite(jdn)) throw new Error(`无效的 JDN：${jdn}`);
  const rounded = Math.trunc(jdn);

  if (rounded < GREGORIAN_START_JDN) {
    const c = rounded + 32082;
    const d = floorDivide(4 * c + 3, 1461);
    const e = c - floorDivide(1461 * d, 4);
    const m = floorDivide(5 * e + 2, 153);
    const day = e - floorDivide(153 * m + 2, 5) + 1;
    const month = m + 3 - 12 * floorDivide(m, 10);
    const year = d - 4800 + floorDivide(m, 10);
    return { year, month, day, calendar: 'julian' };
  }

  const a = rounded + 32044;
  const b = floorDivide(4 * a + 3, 146097);
  const c = a - floorDivide(146097 * b, 4);
  const d = floorDivide(4 * c + 3, 1461);
  const e = c - floorDivide(1461 * d, 4);
  const m = floorDivide(5 * e + 2, 153);
  const day = e - floorDivide(153 * m + 2, 5) + 1;
  const month = m + 3 - 12 * floorDivide(m, 10);
  const year = 100 * b + d - 4800 + floorDivide(m, 10);
  return { year, month, day, calendar: 'gregorian' };
}

function isGregorianDate(year: number, month: number, day: number): boolean {
  if (year > 1582) return true;
  if (year < 1582) return false;
  if (month > 10) return true;
  if (month < 10) return false;
  return day >= 15;
}

export function dateToJdn(year: number, month: number, day: number): number {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    throw new Error(`无效的日期：${year}-${month}-${day}`);
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    throw new Error(`无效的日期：${year}-${month}-${day}`);
  }

  const a = floorDivide(14 - month, 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  const dayPart = day + floorDivide(153 * m + 2, 5) + 365 * y;

  if (isGregorianDate(year, month, day)) {
    return dayPart + floorDivide(y, 4) - floorDivide(y, 100) + floorDivide(y, 400) - 32045;
  }

  return dayPart + floorDivide(y, 4) - 32083;
}

export function formatJdn(jdn: number): string {
  const { year, month, day } = jdnToDate(jdn);
  const sign = year < 0 ? '-' : '';
  const yearText = String(Math.abs(year)).padStart(4, '0');
  return `${sign}${yearText}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export { positiveModulo };
