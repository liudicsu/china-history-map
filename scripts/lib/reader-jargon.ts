/**
 * 面向读者的文案黑名单校验（TR-217 P1-3）。
 * 仅用于课程与专题的读者可见字段（标题、导语、正文、地图说明、题干、选项、解析、出处标签、来源说明），
 * 绝不用于逐字保留的冻结史料引文（quote）或结构化 ID / locator。
 */
import type { Issue } from './issues';

export const READER_JARGON_PATTERN =
  /本票|本库|不设\s*quote|quote\.text|\b(?:pass|piece|unit|regime|story|lesson):[a-z0-9_-]+|\bDEM\b|\bt=\d+|不改几何|不发明|不新绘|不新造|已冻|未冻结|冻结引文|卷0\d{2}|DATA\s*§|\bMVP\b|TR-\d+|OPEN_ISSUES|data-src|npm\s+run|\b(?:GeoJSON|PMTiles)\b|研究笔记|仍待核|左闭右开|不挂作|firstJdn|lastJdn|jdnToDate|era:ddbc-|白名单|维基文库冻结|speed-song\.yaml|redistributable|\bUnitChange\b/i;

export function findReaderJargon(text: string): string | null {
  const match = READER_JARGON_PATTERN.exec(text);
  return match ? match[0] : null;
}

export function checkReaderJargon(
  text: unknown,
  file: string,
  path: string,
  issues: Issue[],
): void {
  if (typeof text !== 'string' || text.length === 0) return;
  const hit = findReaderJargon(text);
  if (hit) {
    issues.push({
      level: 'error',
      file,
      path,
      message: `读者可见文案不得包含内部工程术语「${hit}」`,
    });
  }
}
