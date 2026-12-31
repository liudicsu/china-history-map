import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';

// Chrome desktop / 360 emulation only. Not Safari or a physical device.
// Hover aims at the real map point from the label box; no __chmMaps and no custom driver.

async function changeYear(page: Page, year: number) {
  // Keyboard editing of the real control, not a claim of touch dragging.
  const input = page.getByRole('spinbutton', { name: '年份数字' });
  const slider = page.getByRole('slider', { name: '年份', exact: true });
  await input.fill(String(year));
  await input.press('Enter');
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', String(year));
  await expect(input).toHaveValue(String(year));
  await expect(slider).toHaveAttribute('aria-valuetext', new RegExp(`^${year}\\s*年`));
}

function label(page: Page, id: string) {
  return page.locator(`.capital-label[data-capital-id="${id}"]`);
}

async function waitLabel(locator: Locator) {
  await expect(locator).toBeVisible();
  await expect(locator).toBeInViewport();
}

async function hoverCapitalFromLabel(page: Page, id: string) {
  const target = label(page, id);
  await waitLabel(target);
  // The HTML label can appear before the MapLibre territory-capital circle is
  // hit-testable, and a single early mousemove will not retrigger. Re-read the
  // label box, approach the 2.5px point, and confirm the popup; no fixed sleep.
  let point = { x: 0, y: 0 };
  const popup = page.getByTestId('capital-popup');
  await expect(async () => {
    const box = await target.boundingBox();
    expect(box, id).not.toBeNull();
    // Label is shifted 8px below the projected point (see CapitalLabels).
    const x = box!.x + box!.width / 2;
    const y = box!.y - 8;
    point = { x, y };
    await page.mouse.move(x + 16, y + 16);
    await page.mouse.move(x, y);
    await expect(popup).toHaveAttribute('data-capital-id', id, { timeout: 400 });
  }).toPass({ timeout: 10000, intervals: [150, 250, 400] });
  return point;
}

async function evidence(page: Page, info: TestInfo, name: string) {
  await info.attach(name, { body: await page.screenshot(), contentType: 'image/png' });
}

test('TR111 real 今址 hover follows the year control on an existing capital', async ({
  page,
}, info) => {
  test.skip(
    info.project.name.startsWith('narrow-mobile-') || info.project.use.isMobile === true,
    'This case checks MapLibre mousemove on territory-capital. Narrow / mobile emulation is not a desktop pointer hover; it is also not Safari or a real device. Narrow 360 still checks capital labels in the transfer-year and TR120 Lin’an cases.',
  );
  test.setTimeout(60000);
  await page.goto('./?t=1111&c=114.34028,34.79361&z=7');
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '1111');
  await waitLabel(label(page, 'capital:northern-song-bianliang'));
  await expect(label(page, 'capital:northern-song-bianliang')).toHaveText('开封府（东京）');
  const point = await hoverCapitalFromLabel(page, 'capital:northern-song-bianliang');
  const popup = page.getByTestId('capital-popup');
  await expect(popup).toHaveAttribute('data-capital-id', 'capital:northern-song-bianliang');
  await expect(popup).toContainText('开封府（东京）');
  await expect(popup).toContainText('今址近似');
  await expect(popup).toContainText('今河南开封市');
  await evidence(page, info, 'kaifeng-1111-hover-modern-site');
  await page.mouse.move(point.x + 120, point.y + 120);
  await expect(popup).toHaveCount(0);
  await page.mouse.click(point.x, point.y);
  await expect(popup).toContainText('今址近似');
  await page.mouse.move(point.x + 120, point.y + 120);
  await expect(popup).toHaveCount(0);
  await changeYear(page, 1120);
  await waitLabel(label(page, 'capital:northern-song-bianliang'));
  await hoverCapitalFromLabel(page, 'capital:northern-song-bianliang');
  await expect(popup).toContainText('今址近似');
  await evidence(page, info, 'kaifeng-1120-year-control-still-shown');
});

test('TR111 transfer year still hides the earlier capital after a real year-control change', async ({
  page,
}, info) => {
  test.setTimeout(60000);
  // Camera covers 会宁 and 中都 so both could appear if the old "later-only" rule were still applied wrongly.
  await page.goto('./?t=1152&c=121.6,42.7&z=4');
  await waitLabel(label(page, 'capital:jin-huining'));
  await expect(label(page, 'capital:jin-huining')).toHaveText('會寧府');
  await expect(label(page, 'capital:jin-zhongdu')).toHaveCount(0);
  await evidence(page, info, 'jin-1152-only-huining');
  await changeYear(page, 1153);
  await waitLabel(label(page, 'capital:jin-zhongdu'));
  await expect(label(page, 'capital:jin-zhongdu')).toHaveText('中都（大兴府）');
  await expect(label(page, 'capital:jin-huining')).toHaveCount(0);
  await hoverCapitalFromLabel(page, 'capital:jin-zhongdu');
  const popup = page.getByTestId('capital-popup');
  await expect(popup).toHaveAttribute('data-capital-id', 'capital:jin-zhongdu');
  await expect(popup).toContainText('今址近似');
  await expect(popup).toContainText('今北京市西南');
  await evidence(page, info, 'jin-1153-transfer-only-zhongdu');
});

test('TR120 year control hides the Lin’an capital once the face is painted as Yuan', async ({
  page,
}, info) => {
  test.setTimeout(60000);
  await page.goto('./?t=1275&c=120.16667,30.26667&z=7');
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '1275');
  await waitLabel(label(page, 'capital:southern-song-linan'));
  await expect(label(page, 'capital:southern-song-linan')).toHaveText('临安府');
  await evidence(page, info, 'linan-1275-southern-song-capital-still-shown');
  await changeYear(page, 1276);
  await expect(page.getByTestId('map-view')).toHaveAttribute('data-year', '1276');
  await expect(label(page, 'capital:southern-song-linan')).toHaveCount(0);
  await evidence(page, info, 'linan-1276-capital-hidden-on-yuan-face');
});
