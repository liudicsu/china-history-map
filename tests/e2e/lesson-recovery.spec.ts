import { expect, test, type Locator, type Page } from '@playwright/test';
import { waitLearnFlush } from './learn-flush';
import type { Lesson, LessonsBundle } from '../../schema/lesson';

async function activate(locator: Locator, touch: boolean) {
  if (touch) await locator.tap();
  else await locator.click();
}
async function openLesson(page: Page, id: string, touch: boolean) {
  await activate(page.getByTestId('lesson-menu-button'), touch);
  await activate(page.getByTestId(`lesson-open-${id}`), touch);
  await expect(page.getByTestId('lesson-panel')).toHaveAttribute('data-lesson-id', id);
}
async function complete(page: Page, lesson: Lesson, touch: boolean) {
  await openLesson(page, lesson.id, touch);
  for (const quiz of lesson.quiz) {
    const prefix = `lesson-quiz-${quiz.id}`;
    if (quiz.kind === 'which-regime')
      await activate(page.getByTestId(`${prefix}-option-${quiz.answer}`), touch);
    else if (quiz.kind === 'name-at-time') {
      await page.getByTestId(`${prefix}-input`).fill(quiz.accept[0]);
      await activate(page.getByTestId(`${prefix}-submit`), touch);
    } else {
      // Actual native slider key press; not touchscreen dragging or injected state.
      const number = page.getByRole('spinbutton', { name: '年份数字' });
      await number.fill(String(quiz.answer - 1));
      await number.press('Enter');
      await page.getByRole('slider', { name: '年份', exact: true }).press('ArrowRight');
      await activate(page.getByTestId(`${prefix}-submit`), touch);
    }
    await expect(page.getByTestId(`${prefix}-feedback`)).toHaveAttribute('data-correct', 'true');
  }
  await expect(page.getByTestId('lesson-completed')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  if (process.env.TR109_EXPECT_HEAD) {
    const response = await page.request.get('build-info.json');
    expect(await response.json()).toMatchObject({
      commit: process.env.TR109_EXPECT_HEAD,
      buildKind: 'release',
    });
  }
});

test('TR109 explicit reset clears only this lesson; reload/open/wrong answers never reset automatically', async ({
  page,
  isMobile,
}, info) => {
  test.setTimeout(120000);
  await page.goto('./');
  const response = await page.request.get('data/core/lessons.json');
  const bundle = (await response.json()) as LessonsBundle;
  const first = bundle.lessons.find((lesson) => lesson.id === 'chenqiao-960')!;
  const other = bundle.lessons.find((lesson) => lesson.id === 'chanyuan-1004')!;
  await complete(page, first, isMobile);
  await activate(page.getByRole('button', { name: '关闭课程' }), isMobile);
  await complete(page, other, isMobile);
  await waitLearnFlush(page);
  await page.reload();
  await openLesson(page, first.id, isMobile);
  await expect(page.getByTestId('lesson-completed')).toBeVisible();
  const q1 = first.quiz.find((q) => q.kind === 'which-regime')!;
  if (q1.kind !== 'which-regime') throw new Error('Missing choice question');
  await activate(
    page.getByTestId(`lesson-quiz-q1-option-${(q1.answer + 1) % q1.options.length}`),
    isMobile,
  );
  await expect(page.getByTestId('lesson-quiz-q1-feedback')).toHaveAttribute(
    'data-correct',
    'false',
  );
  await expect(page.getByTestId('lesson-completed')).toBeVisible();
  await waitLearnFlush(page);
  await page.reload();
  await openLesson(page, first.id, isMobile);
  await expect(page.getByTestId('lesson-completed')).toBeVisible();
  await activate(page.getByTestId('lesson-reset'), isMobile);
  await expect(page.getByTestId('lesson-completed')).toHaveCount(0);
  await expect(page.locator('.lesson-quiz-feedback')).toHaveCount(0);
  await expect(page.getByTestId('lesson-quiz-q2-input')).toHaveValue('');
  await waitLearnFlush(page);
  await page.reload();
  await activate(page.getByTestId('lesson-menu-button'), isMobile);
  await expect(page.getByTestId(`lesson-done-${first.id}`)).toHaveCount(0);
  await expect(page.getByTestId(`lesson-done-${other.id}`)).toBeVisible();
  await info.attach('reset-current-only-after-reload', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });
  await activate(page.getByTestId(`lesson-open-${first.id}`), isMobile);
  await expect(page.getByTestId('lesson-completed')).toHaveCount(0);
  await activate(page.getByRole('button', { name: '关闭课程' }), isMobile);
  await openLesson(page, other.id, isMobile);
  await expect(page.getByTestId('lesson-completed')).toBeVisible();
});

for (const fault of ['missing-404', 'http-503', 'network', 'malformed-json']) {
  test(`TR109 lesson load failure ${fault} is explicit and retry recovers`, async ({
    page,
    isMobile,
  }, info) => {
    const pattern = '**/data/core/lessons.json';
    await page.route(pattern, async (route) => {
      if (fault === 'network') await route.abort('failed');
      else
        await route.fulfill({
          status: fault === 'missing-404' ? 404 : fault === 'http-503' ? 503 : 200,
          contentType: 'application/json',
          body: fault === 'malformed-json' ? '{' : '{}',
        });
    });
    await page.goto('./');
    await expect(page.getByTestId('lesson-load-error')).toContainText('课程加载失败');
    await expect(page.getByTestId('lesson-load-error')).toContainText('data/core/lessons.json');
    await activate(page.getByTestId('lesson-menu-button'), isMobile);
    await expect(page.getByTestId('lesson-menu-list')).not.toContainText('暂无课程');
    await info.attach(`load-error-${fault}`, {
      body: await page.screenshot(),
      contentType: 'image/png',
    });
    await page.unroute(pattern);
    await activate(page.getByTestId('lesson-load-retry'), isMobile);
    await expect(page.getByTestId('lesson-load-error')).toHaveCount(0);
    await expect(page.getByTestId('lesson-menu-list').locator('button')).toHaveCount(15);
    await activate(page.getByTestId('lesson-open-chenqiao-960'), isMobile);
    await expect(page.getByTestId('lesson-panel').locator('h2')).toContainText('陈桥兵变');
  });
}

test('TR109 successful empty lesson data remains distinct from a load error', async ({
  page,
  isMobile,
}) => {
  await page.route('**/data/core/lessons.json', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{"lessons":[]}' }),
  );
  await page.goto('./');
  await activate(page.getByTestId('lesson-menu-button'), isMobile);
  await expect(page.getByTestId('lesson-menu-list')).toContainText('暂无课程');
  await expect(page.getByTestId('lesson-load-error')).toHaveCount(0);
  await expect(page.getByTestId('lesson-load-retry')).toHaveCount(0);
});

test('TR109 citation quote stays readable locally when offline and its external link is labelled', async ({
  page,
  context,
  isMobile,
}, info) => {
  await page.goto('./');
  await openLesson(page, 'chenqiao-960', isMobile);
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  try {
    await activate(page.getByTestId('lesson-cite-song1-dianjian').first(), isMobile);
    const card = page.getByTestId('lesson-citation-song1-dianjian');
    await expect(card.locator('blockquote')).toContainText('殿前都點檢');
    await expect(card).toContainText('2570510');
    await expect(card.getByTestId('citation-online-note')).toContainText('外链需联网');
    await expect(card.getByRole('link')).toHaveAttribute(
      'href',
      'https://zh.wikisource.org/w/index.php?oldid=2570510',
    );
    await expect(card.getByRole('link')).toContainText('需联网');
    await card.scrollIntoViewIfNeeded();
    await info.attach('local-quote-offline-external-link-labelled', {
      body: await page.screenshot(),
      contentType: 'image/png',
    });
    // Do not click the external URL or contact any blocked source.
  } finally {
    await context.setOffline(false);
  }
});
