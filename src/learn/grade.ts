import type {
  LessonQuiz,
  NameAtTimeQuiz,
  ScrubToYearQuiz,
  WhichRegimeQuiz,
} from '../../schema/lesson';

/** 填空作答的归一：去首尾与中间空白、全角空格。繁简异体由 accept 列表逐一给出（DESIGN §18）。 */
export function normalizeAnswer(value: string): string {
  return value.replace(/[\s\u3000]+/g, '').trim();
}

export function gradeWhichRegime(quiz: WhichRegimeQuiz, choice: number): boolean {
  return Number.isInteger(choice) && choice === quiz.answer;
}

export function gradeNameAtTime(quiz: NameAtTimeQuiz, input: string): boolean {
  const answer = normalizeAnswer(input);
  if (answer === '') return false;
  return quiz.accept.some((accepted) => normalizeAnswer(accepted) === answer);
}

export function gradeScrubToYear(quiz: ScrubToYearQuiz, year: number): boolean {
  return Number.isInteger(year) && Math.abs(year - quiz.answer) <= quiz.tolerance;
}

export type QuizResponse =
  | { kind: 'which-regime'; choice: number }
  | { kind: 'name-at-time'; input: string }
  | { kind: 'scrub-to-year'; year: number };

export function gradeQuiz(quiz: LessonQuiz, response: QuizResponse): boolean {
  if (quiz.kind === 'which-regime' && response.kind === 'which-regime') {
    return gradeWhichRegime(quiz, response.choice);
  }
  if (quiz.kind === 'name-at-time' && response.kind === 'name-at-time') {
    return gradeNameAtTime(quiz, response.input);
  }
  if (quiz.kind === 'scrub-to-year' && response.kind === 'scrub-to-year') {
    return gradeScrubToYear(quiz, response.year);
  }
  return false;
}

/** 正确答案的展示文字（讲解卡用）。 */
export function answerText(quiz: LessonQuiz): string {
  if (quiz.kind === 'which-regime') return quiz.options[quiz.answer] ?? '';
  if (quiz.kind === 'name-at-time') return quiz.accept[0] ?? '';
  return quiz.tolerance > 0 ? `${quiz.answer} 年（±${quiz.tolerance}）` : `${quiz.answer} 年`;
}
