/**
 * M2 2.9 / TR-214 P2-1 — tone-less pinyin initials (pinyin-pro),
 * isolated in its own lazy-loaded module so SearchPalette loads it on demand
 * instead of bundling pinyin-pro into the shared normalize chunk.
 */
import { pinyin } from 'pinyin-pro';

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
