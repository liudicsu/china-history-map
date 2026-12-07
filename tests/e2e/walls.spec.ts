import { expect, test } from '@playwright/test';

test.describe('Jin jiehao walls @m4', () => {
  test('walls load; panel shows builder/builtFrom/context/remains; OSM attribution', async ({
    page,
  }) => {
    await page.goto('./?year=1180');
    await page.waitForFunction(
      () => {
        const w = window as Window & { __chmWalls?: { count: number } };
        return (w.__chmWalls?.count ?? 0) > 0;
      },
      undefined,
      { timeout: 120_000 },
    );

    const wallId = await page.evaluate(async () => {
      const base = document.querySelector('base')?.href ?? location.href;
      const url = new URL('data/core/walls.json', base).toString();
      const doc = (await (await fetch(url)).json()) as { walls: { id: string }[] };
      return doc.walls[0]?.id ?? null;
    });
    expect(wallId).toBeTruthy();

    const ok = await page.evaluate((id) => {
      const w = window as Window & { __chmSelectWall?: (wallId: string) => boolean };
      return Boolean(id && w.__chmSelectWall?.(id));
    }, wallId);
    expect(ok).toBe(true);

    const panel = page.getByTestId('wall-jin-panel');
    await expect(panel).toBeVisible();
    await expect(page.getByTestId('wall-field-builder')).toHaveText('金');
    await expect(page.getByTestId('wall-field-builtFrom')).toHaveText('1166');
    await expect(page.getByTestId('wall-field-context')).not.toHaveText('未知');
    await expect(page.getByTestId('wall-field-remains')).toHaveText('未知');
    await expect(page.getByTestId('map-attribution')).toContainText('© OpenStreetMap contributors');
  });
});
