const OFFSET = '--compare-swipe-offset';
const SWIPE_BOTTOM = '--compare-swipe-bottom';
const DIFF_TOP = '--compare-diff-top';
const GUIDED_BUBBLE_SELECTOR = '[data-testid="onboarding-bubble"][data-guided-compare="true"]';

export interface SyncCompareSwipeOffsetOptions {
  guidedBubble?: boolean;
}

/** 将卷帘拖柄与差异面板的起点放在对比条与示例条之下，并在移动端引导演示对比态下为底部气泡留出安全区。 */
export function syncCompareSwipeOffset(
  shell: HTMLElement,
  options?: SyncCompareSwipeOffsetOptions,
): () => void {
  const bar = shell.querySelector<HTMLElement>(':scope > .compare-bar');
  const examples = shell.querySelector<HTMLElement>(':scope > .compare-try-bar');
  const swipe = shell.querySelector<HTMLElement>(':scope > .compare-swipe');
  const diff = shell.querySelector<HTMLElement>(':scope > .compare-diff-panel');
  if (!bar || !examples || (!swipe && !diff)) return () => {};

  let observedBubble: HTMLElement | null = null;
  const observer =
    typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => update());

  const update = () => {
    const bottom = Math.max(
      bar.getBoundingClientRect().bottom,
      examples.getBoundingClientRect().bottom,
    );
    if (swipe) {
      const swipeRect = swipe.getBoundingClientRect();
      const offset = Math.max(0, Math.ceil(bottom + 8 - swipeRect.top));
      shell.style.setProperty(OFFSET, `${offset}px`);

      const bubble =
        options?.guidedBubble && typeof document !== 'undefined'
          ? document.querySelector<HTMLElement>(GUIDED_BUBBLE_SELECTOR)
          : null;
      if (bubble && bubble !== observedBubble) {
        if (observedBubble) observer?.unobserve(observedBubble);
        observedBubble = bubble;
        observer?.observe(bubble);
      }
      if (bubble) {
        const bubbleRect = bubble.getBoundingClientRect();
        if (bubbleRect.height > 0 && bubbleRect.top > swipeRect.top) {
          const bottomOffset = Math.max(0, Math.ceil(swipeRect.bottom - (bubbleRect.top - 8)));
          shell.style.setProperty(SWIPE_BOTTOM, `${bottomOffset}px`);
        } else {
          shell.style.removeProperty(SWIPE_BOTTOM);
        }
      } else {
        shell.style.removeProperty(SWIPE_BOTTOM);
      }
    }
    if (diff) {
      const top = Math.max(0, Math.ceil(bottom + 8 - shell.getBoundingClientRect().top));
      shell.style.setProperty(DIFF_TOP, `${top}px`);
    }
  };

  update();
  observer?.observe(bar);
  observer?.observe(examples);
  if (swipe) observer?.observe(swipe);
  window.addEventListener('resize', update);

  const rafId =
    options?.guidedBubble && !observedBubble && typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame(update)
      : null;

  return () => {
    if (rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
    }
    observer?.disconnect();
    window.removeEventListener('resize', update);
    shell.style.removeProperty(OFFSET);
    shell.style.removeProperty(SWIPE_BOTTOM);
    shell.style.removeProperty(DIFF_TOP);
  };
}
