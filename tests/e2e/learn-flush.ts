import { expect, type Page } from '@playwright/test';

/** Wait until learn-state IndexedDB queue finishes before reload. */
export async function waitLearnFlush(page: Page) {
  await page.evaluate(async () => {
    const w = window as Window & { __chmFlushLearnState?: () => Promise<void> };
    if (typeof w.__chmFlushLearnState === 'function') await w.__chmFlushLearnState();
  });
  await expect(page.locator('html')).toHaveAttribute('data-learn-flush', 'idle', {
    timeout: 15_000,
  });
}
