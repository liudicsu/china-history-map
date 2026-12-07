/**
 * Scrollytelling helpers (DESIGN §8.1): map IntersectionObserver ratios
 * to a 1-based chapter index. Pure — unit-tested without MapLibre.
 */

export interface ChapterVisibility {
  /** 1-based chapter index. */
  chapter: number;
  /** IntersectionObserver intersectionRatio in [0, 1]. */
  ratio: number;
}

/** Minimum ratio to treat a card as a scrolly candidate. */
export const SCROLLY_ACTIVE_RATIO = 0.45;

/**
 * Pick the most visible chapter card.
 * Returns null when nothing clears the threshold (keep current chapter).
 */
export function pickScrollyChapter(
  visible: ReadonlyArray<ChapterVisibility>,
  threshold: number = SCROLLY_ACTIVE_RATIO,
): number | null {
  let best: ChapterVisibility | null = null;
  for (const row of visible) {
    if (!Number.isInteger(row.chapter) || row.chapter < 1) continue;
    if (row.ratio < threshold) continue;
    if (
      !best ||
      row.ratio > best.ratio ||
      (row.ratio === best.ratio && row.chapter < best.chapter)
    ) {
      best = row;
    }
  }
  return best?.chapter ?? null;
}

/**
 * Whether a scrolly-driven chapter change should apply.
 * Free-explore must not steal the camera / rewrite the session chapter.
 */
export function shouldApplyScrollyChapter(
  exploring: boolean,
  nextChapter: number | null,
  currentChapter: number,
): nextChapter is number {
  if (exploring) return false;
  if (nextChapter === null) return false;
  return nextChapter !== currentChapter;
}
