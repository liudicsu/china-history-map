/**
 * TR-224：面向读者的政区层级中文标签（全站统一口径）。
 * 内部层级枚举（county / r2 / r1 / regime-direct / sub 等）不得直接展示给读者。
 */
const LEVEL_LABELS: Readonly<Record<string, string>> = {
  county: '县',
  r2: '州府',
  r1: '路省',
  'regime-direct': '直辖',
  sub: '基层',
  seat: '治所',
  prefecture: '州府',
  capital: '都城',
  regime: '政权',
  pass: '关隘',
};

/** 把层级枚举映射为自然中文；未知的纯 ASCII 枚举兜底为「政区」，绝不回显英文枚举。 */
export function levelLabel(level: string | null | undefined): string {
  if (!level) return '';
  const known = LEVEL_LABELS[level];
  if (known) return known;
  if (/^[\x20-\x7e]+$/.test(level)) return '政区';
  return level;
}

const CONFIDENCE_LABELS: Readonly<Record<string, string>> = {
  high: '高',
  medium: '中',
  low: '低',
  none: '未评级',
};

/** 置信度枚举 → 中文；未知的纯 ASCII 枚举兜底为「未评级」，不向读者透出英文。 */
export function confidenceLabel(confidence: string | null | undefined): string {
  if (!confidence) return '';
  const known = Object.hasOwn(CONFIDENCE_LABELS, confidence)
    ? CONFIDENCE_LABELS[confidence]
    : undefined;
  if (known) return known;
  if (/^[\x20-\x7e]+$/.test(confidence)) return '未评级';
  return confidence;
}
