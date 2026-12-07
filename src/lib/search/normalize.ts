/**
 * M2 2.9 — query normalization: 繁简 (opencc) + optional pinyin initials (pinyin-pro).
 */
import { Converter } from 'opencc-js';
import { pinyin } from 'pinyin-pro';

const toSimplified = Converter({ from: 'tw', to: 'cn' });

/** Traditional / variant → simplified for index & query matching. */
export function simplifyChinese(text: string): string {
  if (!text) return '';
  try {
    return toSimplified(text);
  } catch {
    return text;
  }
}

/** Tone-less pinyin initials, lowercase, no separators (杭州 → hz). */
export function pinyinInitials(text: string): string {
  if (!text) return '';
  try {
    const syllables = pinyin(text, { toneType: 'none', type: 'array' }) as string[];
    return syllables.map((s) => (s && /^[a-z]/i.test(s) ? s[0]!.toLowerCase() : '')).join('');
  } catch {
    return '';
  }
}

export type ParsedQuery = {
  raw: string;
  /** Simplified, trimmed; entity-type prefix stripped. */
  text: string;
  /** Optional entity-type prefix, e.g. 关 from `关:剑门`. */
  typePrefix: string | null;
};

const TYPE_PREFIX = /^([\u4e00-\u9fff]{1,4}|[a-zA-Z]{1,16})\s*[:：]\s*(.+)$/;

export function parseSearchQuery(raw: string): ParsedQuery {
  const trimmed = raw.trim();
  const m = TYPE_PREFIX.exec(trimmed);
  if (m) {
    return {
      raw,
      typePrefix: m[1]!.trim(),
      text: simplifyChinese(m[2]!.trim()),
    };
  }
  return { raw, typePrefix: null, text: simplifyChinese(trimmed) };
}
