/**
 * M3 3.5 E2E — compare diff list + swipe keyboard (TR-168).
 * Chrome simulation only; not Safari/device claim.
 * Skips honestly when unit-index product is absent.
 */
import { expect, test } from '@playwright/test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const hasIndex = existsSync(join(process.cwd(), 'public/data/admin/unit-index.json'));

test.describe('E2E M3 3.5 compare', () => {
  test.skip(!hasIndex, 'public/data/admin/unit-index.json absent');

  test('@m3 compare·政区差异 list count > 0 and click flies', async ({ page }) => {
    await page.goto('/?m=compare&t=955&tB=1111&cmp=diff&pos=0.5');
    await page.getByTestId('compare-shell').waitFor({ state: 'visible', timeout: 20000 });
    await page.getByTestId('compare-mode-diff').click();
    const list = page.getByTestId('compare-diff-list');
    await expect(list).toBeVisible({ timeout: 20000 });
    await expect
      .poll(
        async () => Number((await page.getByTestId('compare-diff-list-count').innerText()).trim()),
        {
          timeout: 30000,
        },
      )
      .toBeGreaterThan(0);
    // URL must keep distinct A/B (regression: map year sync must not clobber t with tB)
    await expect.poll(() => new URL(page.url()).searchParams.get('t')).toBe('955');
    await expect.poll(() => new URL(page.url()).searchParams.get('tB')).toBe('1111');
    const first = list.locator('button').first();
    await expect(first).toBeVisible();
    await first.click();
    await expect(page.getByTestId('compare-diff-card')).toBeVisible();
    // Map year should move toward B / focus; URL keeps compare mode.
    await expect.poll(() => new URL(page.url()).searchParams.get('m')).toBe('compare');
    await expect.poll(() => new URL(page.url()).searchParams.get('cmp')).toBe('diff');
  });

  test('@m3 swipe handle ←/→ changes pos by 5%', async ({ page }) => {
    await page.goto('/?m=compare&t=955&tB=1111&cmp=swipe&pos=0.5');
    await page.getByTestId('compare-shell').waitFor({ state: 'visible', timeout: 20000 });
    await page.getByTestId('compare-mode-swipe').click();
    const handle = page.getByTestId('compare-swipe-handle');
    await expect(handle).toBeVisible();
    await handle.focus();
    await expect(handle).toBeFocused();
    const before = Number(await handle.getAttribute('aria-valuenow'));
    await handle.press('ArrowLeft');
    await expect
      .poll(async () => Number(await handle.getAttribute('aria-valuenow')))
      .toBe(before - 5);
    await handle.press('ArrowRight');
    await expect.poll(async () => Number(await handle.getAttribute('aria-valuenow'))).toBe(before);
    // URL pos should update via replaceState
    await expect
      .poll(() => {
        const pos = new URL(page.url()).searchParams.get('pos');
        return pos !== null && Number(pos) >= 0 && Number(pos) <= 1;
      })
      .toBe(true);
  });
});
