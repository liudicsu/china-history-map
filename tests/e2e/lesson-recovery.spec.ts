import { expect, test, type Locator, type Page } from '@playwright/test';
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
  await page.reload();
  await openLesson(page, first.id, isMobile);
  await expect(page.getByTestId('lesson-completed')).toBeVisible();
  await activate(page.getByTestId('lesson-reset'), isMobile);
  await expect(page.getByTestId('lesson-completed')).toHaveCount(0);
  await expect(page.locator('.lesson-quiz-feedback')).toHaveCount(0);
  await expect(page.getByTestId('lesson-quiz-q2-input')).toHaveValue('');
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
