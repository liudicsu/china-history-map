/**
 * M2 2.9 / TR-214 P2-1 / TR-223 P2-2 — tone-less pinyin initials & full spelling (pinyin-pro),
 * isolated in its own lazy-loaded module so SearchPalette loads it on demand
 * instead of bundling pinyin-pro into the shared normalize chunk.
 */
import { pinyin } from 'pinyin-pro';

export type PinyinKeys = {
  initials: string;
  full: string;
  syllables: string[];
};

/** Tone-less pinyin initials and full spelling in one pass (杭州 → { initials: 'hz', full: 'hangzhou' }). */
export function pinyinKeys(text: string): PinyinKeys {
  if (!text) return { initials: '', full: '', syllables: [] };
  try {
    const syllables = pinyin(text, { toneType: 'none', type: 'array' }) as string[];
    let initials = '';
    let full = '';
    const parts: string[] = [];
    for (const s of syllables) {
      if (s && /^[a-z]/i.test(s)) {
        const lower = s.toLowerCase().replace(/[^a-z]/g, '');
        if (lower) {
          initials += lower[0]!;
          full += lower;
          parts.push(lower);
        }
      }
    }
    return { initials, full, syllables: parts };
  } catch {
    return { initials: '', full: '', syllables: [] };
  }
}

/** Tone-less pinyin full spelling, lowercase, no separators (杭州 → hangzhou). */
export function pinyinFull(text: string): string {
  return pinyinKeys(text).full;
}

/** Tone-less pinyin initials, lowercase, no separators (杭州 → hz). */
export function pinyinInitials(text: string): string {
  return pinyinKeys(text).initials;
}
