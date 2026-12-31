/**
 * M2 2.9 / TR-214 P2-1 — query normalization: lightweight one-way 繁→简 table
 * (replaces full opencc-js dictionary in browser runtime; pinyin-pro lives in ./pinyin.ts).
 */
import { convertTraditionalToSimplified } from './t2s-table';

/** Traditional / variant → simplified for index & query matching. */
export function simplifyChinese(text: string): string {
  if (!text) return '';
  try {
    return convertTraditionalToSimplified(text);
  } catch {
    return text;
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
