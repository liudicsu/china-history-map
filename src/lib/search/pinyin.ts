/**
 * M2 2.9 / TR-214 P2-1 / TR-223 P2-2 — tone-less pinyin initials & full spelling (pinyin-pro),
 * isolated in its own lazy-loaded module so SearchPalette loads it on demand
 * instead of bundling pinyin-pro into the shared normalize chunk.
 */
import { pinyin } from 'pinyin-pro';

export type PinyinReading = {
  initials: string;
  full: string;
  syllables: string[];
};

export type PinyinKeys = PinyinReading & {
  /** TR-227 P1-3：历史地名多音字的备选读音（如 会稽 → kuaiji），仅在与默认读音不同时出现。 */
  alternates?: PinyinReading[];
};

/**
 * TR-227 P1-3 / TR-233 P1-3：高频历史地名多音字的标准读音。pinyin-pro 只给出通用读音，
 * 这里按地名中出现的固定搭配补充历史读音，作为备选检索键。
 */
const HISTORICAL_PLACE_READINGS: readonly { phrase: string; readings: readonly string[] }[] = [
  { phrase: '会稽', readings: ['kuai', 'ji'] },
  { phrase: '蔚州', readings: ['yu', 'zhou'] },
  { phrase: '歙县', readings: ['she', 'xian'] },
  { phrase: '歙州', readings: ['she', 'zhou'] },
  { phrase: '解州', readings: ['xie', 'zhou'] },
  { phrase: '解县', readings: ['xie', 'xian'] },
  { phrase: '单县', readings: ['shan', 'xian'] },
  { phrase: '单父', readings: ['shan', 'fu'] },
  { phrase: '乐陵', readings: ['lao', 'ling'] },
  { phrase: '泌阳', readings: ['bi', 'yang'] },
  { phrase: '洪洞', readings: ['hong', 'tong'] },
  { phrase: '涡阳', readings: ['guo', 'yang'] },
  { phrase: '番禺', readings: ['pan', 'yu'] },
  { phrase: '六安', readings: ['lu', 'an'] },
  { phrase: '六合', readings: ['lu', 'he'] },
  { phrase: '浚州', readings: ['xun', 'zhou'] },
  { phrase: '什邡', readings: ['shi', 'fang'] },
  { phrase: '乐清', readings: ['yue', 'qing'] },
  { phrase: '长乐', readings: ['chang', 'le'] },
  { phrase: '乐亭', readings: ['lao', 'ting'] },
  { phrase: '朝邑', readings: ['zhao', 'yi'] },
  { phrase: '蔚县', readings: ['yu', 'xian'] },
  { phrase: '浚县', readings: ['xun', 'xian'] },
  { phrase: '平乐', readings: ['ping', 'le'] },
  { phrase: '繁峙', readings: ['fan', 'shi'] },
  { phrase: '繁畤', readings: ['fan', 'shi'] },
  { phrase: '荥泽', readings: ['xing', 'ze'] },
];

/** 小写、去声调，并把 ü（含 NFD 组合形式与 v 写法）归一为 u，避免 ü 被当作非字母删除。 */
export function normalizePinyinSyllable(syllable: string): string {
  return syllable
    .toLowerCase()
    .normalize('NFD')
    .replace(/\u0308/g, '')
    .replace(/ü/g, 'u')
    .replace(/v/g, 'u')
    .replace(/[^a-z]/g, '');
}

function readingOf(syllables: readonly string[]): PinyinReading {
  let initials = '';
  let full = '';
  const parts: string[] = [];
  for (const syllable of syllables) {
    if (!syllable) continue;
    initials += syllable[0]!;
    full += syllable;
    parts.push(syllable);
  }
  return { initials, full, syllables: parts };
}

/** Tone-less pinyin initials and full spelling in one pass (杭州 → { initials: 'hz', full: 'hangzhou' }). */
export function pinyinKeys(text: string): PinyinKeys {
  if (!text) return { initials: '', full: '', syllables: [] };
  try {
    const raw = pinyin(text, { toneType: 'none', type: 'array' }) as string[];
    // 仅保留以字母开头的音节，并记录其在原文中的字符位置，便于替换多音字读音。
    const chars = Array.from(text);
    const aligned = raw.length === chars.length;
    const syllables: string[] = [];
    const charIndexes: number[] = [];
    raw.forEach((s, i) => {
      if (s && /^[a-z]/i.test(s)) {
        const lower = normalizePinyinSyllable(s);
        if (lower) {
          syllables.push(lower);
          charIndexes.push(i);
        }
      }
    });
    const base = readingOf(syllables);
    const result: PinyinKeys = { ...base };
    if (!aligned || syllables.length === 0) return result;

    const alternates: PinyinReading[] = [];
    const seen = new Set<string>([base.full]);
    for (const { phrase, readings } of HISTORICAL_PLACE_READINGS) {
      let from = 0;
      for (;;) {
        const at = text.indexOf(phrase, from);
        if (at < 0) break;
        from = at + 1;
        const startChar = Array.from(text.slice(0, at)).length;
        const next = syllables.slice();
        let replaced = false;
        for (let k = 0; k < readings.length; k += 1) {
          const pos = charIndexes.indexOf(startChar + k);
          if (pos < 0) continue;
          if (next[pos] !== readings[k]) {
            next[pos] = readings[k]!;
            replaced = true;
          }
        }
        if (!replaced) continue;
        const alt = readingOf(next);
        if (seen.has(alt.full)) continue;
        seen.add(alt.full);
        alternates.push(alt);
      }
    }

    // TR-233 P1-3：地名中的「都」默认按 dou 索引时，自动补充标准地名读音 du 的备选键，
    // 使大都路/江都府/洪都府/益都路/宁都州/都昌县等全部 43 个含「都」政区均可用 du 命中。
    const duNext = syllables.slice();
    let duReplaced = false;
    for (let pos = 0; pos < charIndexes.length; pos += 1) {
      if (chars[charIndexes[pos]!] === '都' && duNext[pos] === 'dou') {
        duNext[pos] = 'du';
        duReplaced = true;
      }
    }
    if (duReplaced) {
      const alt = readingOf(duNext);
      if (!seen.has(alt.full)) {
        seen.add(alt.full);
        alternates.push(alt);
      }
    }

    if (alternates.length > 0) result.alternates = alternates;
    return result;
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
