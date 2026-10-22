import * as OpenCC from 'opencc-js';

let converter: ((text: string) => string) | undefined;

function openccConverter(): (text: string) => string {
  // 't'→'cn'（与 scripts/validate/quotes.ts 一致）；'tw'→'cn' 会把已简化的
  // 显著 改写成 显着，令简体门产生假阳性。
  converter ??= OpenCC.Converter({ from: 't', to: 'cn' });
  return converter;
}

export function toSimplifiedZh(text: string): string {
  return openccConverter()(text);
}

export function isSimplifiedZh(text: string): boolean {
  return toSimplifiedZh(text) === text;
}

export function normalizeNameForMatch(text: string): string {
  return toSimplifiedZh(text)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replaceAll('臺', '台');
}

/**
 * 台湾作为国家的名称表述（针对 normalizeNameForMatch 之后的文本匹配）。
 * 「台湾海峡」一类串同样命中，这是设计意图：仅 CN-TW 省要素的
 * name_zh:'台湾省' 可豁免，且豁免写在校验器里（不在本帮助函数内）；
 * 自由文本键 note/verifyNote 也由校验器排除。
 */
export const TAIWAN_COUNTRY_NAME_PATTERNS: readonly RegExp[] = [
  /台湾/,
  /中华民国/,
  /中华台北/,
  /\btaiwan\b/,
  /\btwn\b/,
  /\broc\b/,
  /\br\.o\.c\.?(?=\W|$)/,
  /\bt\.w\.n\.?(?=\W|$)/,
  /republic of china/,
  /formosa/,
  /chinese taipei/,
];

export function containsTaiwanCountryName(value: string): boolean {
  const normalised = normalizeNameForMatch(value);
  return TAIWAN_COUNTRY_NAME_PATTERNS.some((pattern) => pattern.test(normalised));
}
