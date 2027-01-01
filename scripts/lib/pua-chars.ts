/**
 * TR-228 P2-4：Unicode 私用区（PUA）字符检查。
 * 覆盖基本私用区 U+E000–U+F8FF 与补充私用区 A/B（U+F0000–U+FFFFD、U+100000–U+10FFFD）。
 * 仅产生 warning，不修改任何来源数据，也不把上游遗留的 PUA 字判为阻断错误。
 */
import { existsSync, readFileSync } from 'node:fs';
import type { Issue } from './issues';

export type PuaHit = { char: string; codePoint: string; index: number };

export function isPuaCodePoint(cp: number): boolean {
  return (
    (cp >= 0xe000 && cp <= 0xf8ff) ||
    (cp >= 0xf0000 && cp <= 0xffffd) ||
    (cp >= 0x100000 && cp <= 0x10fffd)
  );
}

export function formatCodePoint(cp: number): string {
  return `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
}

export function findPuaChars(text: string): PuaHit[] {
  const hits: PuaHit[] = [];
  let index = 0;
  for (const char of text) {
    const cp = char.codePointAt(0)!;
    if (isPuaCodePoint(cp)) hits.push({ char, codePoint: formatCodePoint(cp), index });
    index += char.length;
  }
  return hits;
}

function describe(text: string): string {
  return text.replace(
    /[\uE000-\uF8FF\u{F0000}-\u{FFFFD}\u{100000}-\u{10FFFD}]/gu,
    (c) => `[${formatCodePoint(c.codePointAt(0)!)}]`,
  );
}

/** 递归遍历 JSON 值中的全部字符串，返回含 PUA 字符的 warning。 */
export function collectPuaWarningsFromValue(value: unknown, file: string, path = ''): Issue[] {
  const issues: Issue[] = [];
  if (typeof value === 'string') {
    const hits = findPuaChars(value);
    if (hits.length > 0) {
      const codes = [...new Set(hits.map((h) => h.codePoint))].join('、');
      issues.push({
        level: 'warn',
        file,
        path,
        message: `文本含 Unicode 私用区（PUA）字符 ${codes}：「${describe(value)}」，请回查上游来源确认字形，勿自行替换`,
      });
    }
    return issues;
  }
  if (Array.isArray(value)) {
    value.forEach((item, i) => {
      issues.push(...collectPuaWarningsFromValue(item, file, `${path}[${i}]`));
    });
    return issues;
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      issues.push(
        ...collectPuaWarningsFromValue(key, file, path ? `${path}.${key}(键)` : `${key}(键)`),
      );
      issues.push(...collectPuaWarningsFromValue(child, file, path ? `${path}.${key}` : key));
    }
  }
  return issues;
}

/** 扫描存在的 JSON 文件；文件不存在（如干净树无构建产物）时跳过。 */
export function collectPuaWarningsFromJsonFile(file: string, displayFile = file): Issue[] {
  if (!existsSync(file)) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return [];
  }
  return collectPuaWarningsFromValue(parsed, displayFile);
}
