const OFFSET = '--compare-swipe-offset';
const DIFF_TOP = '--compare-diff-top';

/** 将卷帘拖柄与差异面板的起点放在对比条与示例条之下，并随控件尺寸和视口变化更新。 */
export function syncCompareSwipeOffset(shell: HTMLElement): () => void {
  const bar = shell.querySelector<HTMLElement>(':scope > .compare-bar');
  const examples = shell.querySelector<HTMLElement>(':scope > .compare-try-bar');
  const swipe = shell.querySelector<HTMLElement>(':scope > .compare-swipe');
  const diff = shell.querySelector<HTMLElement>(':scope > .compare-diff-panel');
  if (!bar || !examples || (!swipe && !diff)) return () => {};

  const update = () => {
    const bottom = Math.max(
      bar.getBoundingClientRect().bottom,
      examples.getBoundingClientRect().bottom,
    );
    if (swipe) {
      const offset = Math.max(0, Math.ceil(bottom + 8 - swipe.getBoundingClientRect().top));
      shell.style.setProperty(OFFSET, `${offset}px`);
    }
    if (diff) {
      const top = Math.max(0, Math.ceil(bottom + 8 - shell.getBoundingClientRect().top));
      shell.style.setProperty(DIFF_TOP, `${top}px`);
    }
  };

  update();
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
  observer?.observe(bar);
  observer?.observe(examples);
  if (swipe) observer?.observe(swipe);
  window.addEventListener('resize', update);
  return () => {
    observer?.disconnect();
    window.removeEventListener('resize', update);
    shell.style.removeProperty(OFFSET);
    shell.style.removeProperty(DIFF_TOP);
  };
}
