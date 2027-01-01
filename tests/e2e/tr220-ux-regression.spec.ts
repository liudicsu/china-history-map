import { expect, test, type Page } from '@playwright/test';

type KeydownLogEntry = {
  key: string;
  code: string;
  defaultPrevented: boolean;
  targetTag: string;
};

async function installKeydownProbe(page: Page) {
  // Attach AFTER React has mounted App's window keydown listener so this runs synchronously
  // right after App's listener on the same event dispatch (async import().then() would still be false).
  await page.evaluate(() => {
    const win = window as Window & { __tr221Keydowns?: KeydownLogEntry[] };
    win.__tr221Keydowns = [];
    window.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      win.__tr221Keydowns?.push({
        key: e.key,
        code: e.code,
        defaultPrevented: e.defaultPrevented,
        targetTag: target?.tagName ?? '',
      });
    });
  });
}

async function getKeydownLogs(page: Page): Promise<KeydownLogEntry[]> {
  return page.evaluate(() => {
    const win = window as Window & { __tr221Keydowns?: KeydownLogEntry[] };
    return win.__tr221Keydowns ?? [];
  });
}

test.describe('TR-218..TR-220 core UX E2E regression guards', () => {
  test('TR-220: first cold keypress synchronously calls preventDefault and triggers action; focused year input is never intercepted', async ({
    browser,
    isMobile,
  }) => {
    test.skip(isMobile, '桌面端全局快捷键测试');

    const cases: Array<{
      name: string;
      key: string;
      expectedKey: string;
      verifyAction: (page: Page) => Promise<void>;
    }> = [
      {
        name: 'ArrowRight jumps to next keyframe year',
        key: 'ArrowRight',
        expectedKey: 'ArrowRight',
        verifyAction: async (page) => {
          await expect
            .poll(async () => Number(await page.getByTestId('year-input').inputValue()), {
              timeout: 10_000,
            })
            .toBeGreaterThan(1111);
        },
      },
      {
        name: 'ArrowLeft jumps to previous keyframe year',
        key: 'ArrowLeft',
        expectedKey: 'ArrowLeft',
        verifyAction: async (page) => {
          await expect
            .poll(async () => Number(await page.getByTestId('year-input').inputValue()), {
              timeout: 10_000,
            })
            .toBeLessThan(1111);
        },
      },
      {
        name: 'Space toggles playback',
        key: 'Space',
        expectedKey: ' ',
        verifyAction: async (page) => {
          await expect(page.getByTestId('year-play-toggle')).toHaveAttribute(
            'aria-pressed',
            'true',
            { timeout: 10_000 },
          );
        },
      },
      {
        name: 'Slash opens and focuses search',
        key: '/',
        expectedKey: '/',
        verifyAction: async (page) => {
          await expect(page.getByTestId('search-palette')).toBeVisible({ timeout: 10_000 });
          await expect(page.getByTestId('search-input')).toBeFocused({ timeout: 10_000 });
        },
      },
    ];

    // Each shortcut runs in a brand-new context so the lazy shortcut dispatcher has never been loaded.
    for (const item of cases) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      try {
        const page = await context.newPage();
        await page.addInitScript(() => {
          window.localStorage.setItem('chm:onboarding:v1', 'completed');
        });
        await page.goto('./?t=1111&z=4&c=105,35');
        await expect(page.getByTestId('year-input')).toHaveValue('1111', { timeout: 15_000 });
        await installKeydownProbe(page);

        await page.keyboard.press(item.key);
        const logs = await getKeydownLogs(page);
        const firstHit = logs.find((entry) => entry.key === item.expectedKey);
        expect(firstHit, `${item.name}: keydown should be observed`).toBeDefined();
        expect(
          firstHit?.defaultPrevented,
          `${item.name}: first cold keypress must call preventDefault() synchronously`,
        ).toBe(true);

        await item.verifyAction(page);
      } finally {
        await context.close();
      }
    }

    // Negative check: focusing year-input must NOT be intercepted by global shortcuts.
    const inputContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    try {
      const page = await inputContext.newPage();
      await page.addInitScript(() => {
        window.localStorage.setItem('chm:onboarding:v1', 'completed');
      });
      await page.goto('./?t=1111&z=4&c=105,35');
      const yearInput = page.getByTestId('year-input');
      await expect(yearInput).toHaveValue('1111', { timeout: 15_000 });
      await installKeydownProbe(page);

      await yearInput.click();
      await expect(yearInput).toBeFocused();
      for (const k of ['ArrowLeft', 'ArrowRight', 'Space', '/']) {
        await page.keyboard.press(k);
      }

      const logs = await getKeydownLogs(page);
      const inputLogs = logs.filter((entry) => entry.targetTag === 'INPUT');
      expect(inputLogs.length).toBeGreaterThanOrEqual(4);
      for (const entry of inputLogs) {
        expect(
          entry.defaultPrevented,
          `key ${entry.key} inside year-input must not be prevented`,
        ).toBe(false);
      }
      await expect(page.getByTestId('search-palette')).toHaveCount(0);
      await expect(page.getByTestId('year-play-toggle')).toHaveAttribute('aria-pressed', 'false');

      // Verify editing inside year-input still works cleanly.
      await yearInput.fill('1142');
      await yearInput.press('Enter');
      await expect(yearInput).toHaveValue('1142');
    } finally {
      await inputContext.close();
    }
  });

  test('TR-220: onboarding step persists at 2 / 4 across opening and closing shortcut help and search overlays', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, '桌面端快捷键帮助与搜索浮层测试');

    await page.goto('./?t=1111&z=4&c=105,35');
    const bubble = page.getByTestId('onboarding-bubble');
    await expect(bubble).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('onboarding-progress')).toContainText('1 / 4');

    // Advance to step 2 (2 / 4)
    await page.getByTestId('onboarding-next').click();
    await expect(page.getByTestId('onboarding-progress')).toContainText('2 / 4');

    // Open and close shortcut help overlay
    await page.getByTestId('shortcut-help-open').click();
    await expect(page.getByTestId('shortcut-help-overlay')).toBeVisible({ timeout: 10_000 });
    await expect(bubble).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('shortcut-help-overlay')).toHaveCount(0);
    await expect(bubble).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('onboarding-progress')).toContainText('2 / 4');

    // Open and close search palette
    await page.getByTestId('search-open').click();
    await expect(page.getByTestId('search-palette')).toBeVisible({ timeout: 10_000 });
    await expect(bubble).toHaveCount(0);
    await page.getByTestId('search-close').click();
    await expect(page.getByTestId('search-palette')).toHaveCount(0);
    await expect(bubble).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('onboarding-progress')).toContainText('2 / 4');
  });

  test('TR-218: compare & route year inputs never jump to year 0 when cleared and restore valid year on blur; CompareBar tabs use aria-selected', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('chm:onboarding:v1', 'completed');
    });

    // 1. Compare mode
    await page.goto('./?m=compare&t=1111&tB=1142&cmp=swipe&z=4&c=105,35');
    await expect(page.getByTestId('compare-bar')).toBeVisible({ timeout: 15_000 });

    const tabs = page.getByTestId('compare-bar').locator('[role="tab"]');
    const tabCount = await tabs.count();
    expect(tabCount).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < tabCount; i += 1) {
      const tab = tabs.nth(i);
      const ariaSelected = await tab.getAttribute('aria-selected');
      const ariaPressed = await tab.getAttribute('aria-pressed');
      expect(['true', 'false']).toContain(ariaSelected);
      expect(ariaPressed).toBeNull();
    }
    await expect(page.getByTestId('compare-mode-swipe')).toHaveAttribute('aria-selected', 'true');

    // Clear compare-year-a via Backspace; URL must never jump to t=0, blur restores 1111
    const yearA = page.getByTestId('compare-year-a');
    await expect(yearA).toHaveValue('1111');
    await yearA.click();
    await yearA.selectText();
    await page.keyboard.press('Backspace');
    await expect(yearA).toHaveValue('');
    expect(new URL(page.url()).searchParams.get('t')).not.toBe('0');
    await yearA.blur();
    await expect(yearA).toHaveValue('1111');
    expect(new URL(page.url()).searchParams.get('t')).not.toBe('0');

    // Clear compare-year-b via Backspace; URL must never jump to tB=0, blur restores 1142
    const yearB = page.getByTestId('compare-year-b');
    await expect(yearB).toHaveValue('1142');
    await yearB.click();
    await yearB.selectText();
    await page.keyboard.press('Backspace');
    await expect(yearB).toHaveValue('');
    expect(new URL(page.url()).searchParams.get('tB')).not.toBe('0');
    await yearB.blur();
    await expect(yearB).toHaveValue('1142');
    expect(new URL(page.url()).searchParams.get('tB')).not.toBe('0');

    // 2. Route mode
    await page.goto('./?m=route&z=4&c=105,35');
    await expect(page.getByTestId('route-panel')).toBeVisible({ timeout: 15_000 });

    const routeYear = page.getByTestId('route-year');
    const initialRouteYear = await routeYear.inputValue();
    expect(Number(initialRouteYear)).toBeGreaterThanOrEqual(907);
    expect(Number(initialRouteYear)).toBeLessThanOrEqual(1368);
    await routeYear.focus();
    await routeYear.fill('');
    await expect(routeYear).toHaveValue('');
    await routeYear.blur();
    await expect(routeYear).toHaveValue(initialRouteYear);

    const routeYearB = page.getByTestId('route-year-b');
    const initialRouteYearB = await routeYearB.inputValue();
    expect(Number(initialRouteYearB)).toBeGreaterThanOrEqual(907);
    expect(Number(initialRouteYearB)).toBeLessThanOrEqual(1368);
    await routeYearB.focus();
    await routeYearB.fill('');
    await expect(routeYearB).toHaveValue('');
    await routeYearB.blur();
    await expect(routeYearB).toHaveValue(initialRouteYearB);
  });

  test('TR-218: price converter shows explicit prompt for 0/empty qty and Chinese unit labels in conversion steps', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, '桌面端顶栏物价卡入口测试');

    await page.addInitScript(() => {
      window.localStorage.setItem('chm:onboarding:v1', 'completed');
    });

    await page.goto('./?t=1111&z=4&c=105,35');
    await page.getByTestId('price-card-open').click();
    await expect(page.getByTestId('price-card-panel')).toBeVisible({ timeout: 15_000 });

    await page.getByTestId('price-tab-converter').click();
    const qtyInput = page.getByTestId('converter-qty');
    await expect(qtyInput).toBeVisible();

    // 0 -> explicit invalid-quantity hint, NOT missing-historical-rate error
    await qtyInput.fill('0');
    const invalidBanner = page.getByTestId('converter-qty-invalid');
    await expect(invalidBanner).toBeVisible();
    await expect(invalidBanner).toContainText('请输入大于 0 的数量');
    await expect(page.getByTestId('converter-target-result')).not.toContainText(
      '史料缺少可考证比价',
    );

    // Empty -> explicit invalid-quantity hint, NOT missing-historical-rate error
    await qtyInput.fill('');
    await expect(invalidBanner).toBeVisible();
    await expect(invalidBanner).toContainText('请输入大于 0 的数量');
    await expect(page.getByTestId('converter-target-result')).not.toContainText(
      '史料缺少可考证比价',
    );

    // Valid positive number -> steps list displays Chinese unit labels, no raw English unit IDs
    await qtyInput.fill('2');
    await expect(invalidBanner).toHaveCount(0);
    const steps = page.getByTestId('converter-steps');
    await expect(steps).toBeVisible();
    const stepsText = (await steps.textContent()) ?? '';
    expect(stepsText).toMatch(/[文贯两石斗斤缗锭]/);
    expect(stepsText).not.toMatch(/\b(wen|guan|liang|silver_liang|copper_wen|shi|dou|jin|ding)\b/i);
  });
});
