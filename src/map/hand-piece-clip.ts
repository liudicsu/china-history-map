import type { HandPieceClip } from '../../schema/types';

export const HAND_PIECE_CLIP_PATH = 'data/admin/hand-piece-clip.json';

export function parseHandPieceClip(raw: unknown): HandPieceClip {
  const result: HandPieceClip = {};
  if (typeof raw !== 'object' || raw === null) return result;
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value !== 'object' || value === null) continue;
    const entry = value as { action?: unknown; clipBy?: unknown };
    if (entry.action !== 'hide' && entry.action !== 'clip') continue;
    if (entry.clipBy !== undefined && !Array.isArray(entry.clipBy)) continue;
    if (
      entry.clipBy !== undefined &&
      !(entry.clipBy as unknown[]).every((item) => typeof item === 'string')
    ) {
      continue;
    }
    result[id] =
      entry.clipBy === undefined
        ? { action: entry.action }
        : {
            action: entry.action,
            clipBy: entry.clipBy as string[],
          };
  }
  return result;
}

export function hiddenPieceIds(clip: HandPieceClip): string[] {
  // M1/M2-pre：clip 也按隐藏处理（把 piece 整体藏掉）；真正的运行期裁剪
  // 要等 M2 的 admin dissolve pieces 到位后才实现。
  return Object.keys(clip).sort();
}

export async function loadHandPieceClip(
  baseHref: string,
  pieceCount: number,
  fetchImpl: typeof fetch = fetch,
): Promise<HandPieceClip> {
  if (pieceCount === 0) return {};
  try {
    const response = await fetchImpl(new URL(HAND_PIECE_CLIP_PATH, baseHref).href);
    if (!response.ok) return {};
    return parseHandPieceClip(await response.json());
  } catch {
    return {};
  }
}
