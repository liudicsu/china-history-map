/**
 * M3 3.5 E2E — compare diff list + swipe keyboard (TR-168 QC2).
 * Chrome simulation only; not Safari/device claim.
 * Must run against release build whose build-info.commit === committed HEAD.
 */
import { expect, test } from '@playwright/test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const hasIndex = existsSync(join(process.cwd(), 'public/data/admin/unit-index.json'));

function parseCenter(search: string): { lng: number; lat: number } | null {
  const c = new URLSearchParams(search).get('c');
  if (!c) return null;
  const [lng, lat] = c.split(',').map(Number);
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  return { lng, lat };
}

function haversineKm(a: { lng: number; lat: number }, b: { lng: number; lat: number }): number {
  const R = 6371;
  const toR = (d: number) => (d * Math.PI) / 180;
  const dLat = toR(b.lat - a.lat);
  const dLng = toR(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

test.describe('E2E M3 3.5 compare', () => {
  test.skip(!hasIndex, 'public/data/admin/unit-index.json absent');

  test('@m3 compare·政区差异 list count > 0 and click flies to seat', async ({ page }) => {
    await page.goto('/?m=compare&t=955&tB=1111&cmp=diff&pos=0.5&c=105,35&z=3.5');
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
    await expect.poll(() => new URL(page.url()).searchParams.get('t')).toBe('955');
    await expect.poll(() => new URL(page.url()).searchParams.get('tB')).toBe('1111');

    // Prefer a rename that carries a seat (data attributes)
    const renameWithSeat = list
      .locator('button.compare-diff-kind-rename[data-seat-lng]:not([data-seat-lng=""])')
      .first();
    const target =
      (await renameWithSeat.count()) > 0
        ? renameWithSeat
        : list.locator('button[data-seat-lng]:not([data-seat-lng=""])').first();
    await expect(target).toBeVisible();
    const lng = Number(await target.getAttribute('data-seat-lng'));
    const lat = Number(await target.getAttribute('data-seat-lat'));
    expect(Number.isFinite(lng) && Number.isFinite(lat)).toBe(true);
    const expectedSeat = { lng, lat };
    await target.click();
    await expect(page.getByTestId('compare-diff-card')).toBeVisible();
    await expect
      .poll(
        () => {
          const center = parseCenter(new URL(page.url()).search);
          if (!center) return 1e9;
          return haversineKm(center, expectedSeat);
        },
        { timeout: 20000 },
      )
      .toBeLessThan(50);
  });

  test('@m3 swipe handle ←/→ changes pos by 5%', async ({ page }) => {
    await page.goto('/?m=compare&t=955&tB=1111&cmp=swipe&pos=0.5');
    await page.getByTestId('compare-shell').waitFor({ state: 'visible', timeout: 20000 });
    await page.getByTestId('compare-mode-swipe').click();
    await expect(page.getByTestId('compare-swipe-map-a')).toBeVisible();
    await expect(page.getByTestId('compare-swipe-map-b')).toBeVisible();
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
  });
});
