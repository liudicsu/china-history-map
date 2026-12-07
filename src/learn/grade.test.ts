import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import type { Lesson, NameAtTimeQuiz, ScrubToYearQuiz, WhichRegimeQuiz } from '../../schema/lesson';
import { answerText, gradeQuiz, normalizeAnswer } from './grade';

const lesson = parse(
  readFileSync(new URL('../../data-src/lessons/liao-song-xia-1111.yaml', import.meta.url), 'utf8'),
) as Lesson;
const [q1, q2, q3] = lesson.quiz as [WhichRegimeQuiz, NameAtTimeQuiz, ScrubToYearQuiz];

describe('lesson grading (TR-97)', () => {
  it('which-regime: only 辽 is correct for 1111 幽州', () => {
    const correct = q1.options.map((_, choice) => gradeQuiz(q1, { kind: 'which-regime', choice }));
    expect(correct.filter(Boolean)).toHaveLength(1);
    expect(q1.options[correct.indexOf(true)]).toBe('辽');
    expect(answerText(q1)).toBe('辽');
  });

  it('name-at-time: accepts 贞观 / 貞觀 with spaces, rejects 天庆 / 政和 / empty', () => {
    expect(gradeQuiz(q2, { kind: 'name-at-time', input: '贞观' })).toBe(true);
    expect(gradeQuiz(q2, { kind: 'name-at-time', input: ' 貞 觀 ' })).toBe(true);
    expect(gradeQuiz(q2, { kind: 'name-at-time', input: '天庆' })).toBe(false);
    expect(gradeQuiz(q2, { kind: 'name-at-time', input: '政和' })).toBe(false);
    expect(gradeQuiz(q2, { kind: 'name-at-time', input: '' })).toBe(false);
    expect(normalizeAnswer('\u3000贞 观\n')).toBe('贞观');
  });

  it('scrub-to-year: 1114 only (tolerance 0)', () => {
    expect(gradeQuiz(q3, { kind: 'scrub-to-year', year: 1114 })).toBe(true);
    expect(gradeQuiz(q3, { kind: 'scrub-to-year', year: 1111 })).toBe(false);
    expect(gradeQuiz(q3, { kind: 'scrub-to-year', year: 1115 })).toBe(false);
    expect(gradeQuiz({ ...q3, tolerance: 1 }, { kind: 'scrub-to-year', year: 1115 })).toBe(true);
    expect(answerText(q3)).toBe('1114 年');
  });

  it('mismatched response kinds are never correct', () => {
    expect(gradeQuiz(q1, { kind: 'scrub-to-year', year: 1111 })).toBe(false);
    expect(gradeQuiz(q3, { kind: 'which-regime', choice: 1 })).toBe(false);
  });
});

function loadLesson(file: string): Lesson {
  return parse(
    readFileSync(new URL(`../../data-src/lessons/${file}`, import.meta.url), 'utf8'),
  ) as Lesson;
}

describe('lesson grading (TR-98: 1142, 1234)', () => {
  it('lesson 1142: 金 for 唐州, 淮 (not 淮河 / 长江), 1141 only', () => {
    const [a, b, c] = loadLesson('song-jin-1142.yaml').quiz as [
      WhichRegimeQuiz,
      NameAtTimeQuiz,
      ScrubToYearQuiz,
    ];
    const correct = a.options.map((_, choice) => gradeQuiz(a, { kind: 'which-regime', choice }));
    expect(correct.filter(Boolean)).toHaveLength(1);
    expect(answerText(a)).toBe('金');
    expect(gradeQuiz(b, { kind: 'name-at-time', input: ' 淮 ' })).toBe(true);
    expect(gradeQuiz(b, { kind: 'name-at-time', input: '淮河' })).toBe(false);
    expect(gradeQuiz(b, { kind: 'name-at-time', input: '长江' })).toBe(false);
    expect(gradeQuiz(c, { kind: 'scrub-to-year', year: 1141 })).toBe(true);
    expect(gradeQuiz(c, { kind: 'scrub-to-year', year: 1142 })).toBe(false);
    expect(answerText(c)).toBe('1141 年');
  });

  it('lesson 1234: 蒙古（大元）, 承麟, 1233 only', () => {
    const [a, b, c] = loadLesson('caizhou-jin-1234.yaml').quiz as [
      WhichRegimeQuiz,
      NameAtTimeQuiz,
      ScrubToYearQuiz,
    ];
    const correct = a.options.map((_, choice) => gradeQuiz(a, { kind: 'which-regime', choice }));
    expect(correct.filter(Boolean)).toHaveLength(1);
    expect(answerText(a)).toBe('蒙古（大元）');
    expect(gradeQuiz(b, { kind: 'name-at-time', input: '承麟' })).toBe(true);
    expect(gradeQuiz(b, { kind: 'name-at-time', input: '守绪' })).toBe(false);
    expect(gradeQuiz(c, { kind: 'scrub-to-year', year: 1233 })).toBe(true);
    expect(gradeQuiz(c, { kind: 'scrub-to-year', year: 1232 })).toBe(false);
    expect(gradeQuiz(c, { kind: 'scrub-to-year', year: 1234 })).toBe(false);
  });
});

describe('lesson grading (TR-99: 1279)', () => {
  it('lesson 1279: 元, 陆秀夫 (繁简皆可), 1276 only', () => {
    const [a, b, c] = loadLesson('yashan-song-1279.yaml').quiz as [
      WhichRegimeQuiz,
      NameAtTimeQuiz,
      ScrubToYearQuiz,
    ];
    const correct = a.options.map((_, choice) => gradeQuiz(a, { kind: 'which-regime', choice }));
    expect(correct.filter(Boolean)).toHaveLength(1);
    expect(answerText(a)).toBe('元');
    expect(gradeQuiz(b, { kind: 'name-at-time', input: '陆秀夫' })).toBe(true);
    expect(gradeQuiz(b, { kind: 'name-at-time', input: '陸秀夫' })).toBe(true);
    expect(gradeQuiz(b, { kind: 'name-at-time', input: '张世杰' })).toBe(false);
    expect(gradeQuiz(c, { kind: 'scrub-to-year', year: 1276 })).toBe(true);
    expect(gradeQuiz(c, { kind: 'scrub-to-year', year: 1278 })).toBe(false);
    expect(gradeQuiz(c, { kind: 'scrub-to-year', year: 1279 })).toBe(false);
  });
});

describe('TR-103 founding is not unification: 960 quiz grading', () => {
  it('accepts 宋 / 赵匡胤 / 979, rejects 后周 / 赵光义 / 960', () => {
    const [a, b, c] = loadLesson('chenqiao-960.yaml').quiz as [
      WhichRegimeQuiz,
      NameAtTimeQuiz,
      ScrubToYearQuiz,
    ];
    expect(gradeQuiz(a, { kind: 'which-regime', choice: 1 })).toBe(true);
    expect(gradeQuiz(a, { kind: 'which-regime', choice: 0 })).toBe(false);
    expect(gradeQuiz(b, { kind: 'name-at-time', input: '趙匡胤' })).toBe(true);
    expect(gradeQuiz(b, { kind: 'name-at-time', input: '赵光义' })).toBe(false);
    expect(gradeQuiz(c, { kind: 'scrub-to-year', year: 979 })).toBe(true);
    expect(gradeQuiz(c, { kind: 'scrub-to-year', year: 960 })).toBe(false);
    expect(gradeQuiz(c, { kind: 'scrub-to-year', year: 978 })).toBe(false);
    expect(gradeQuiz(c, { kind: 'scrub-to-year', year: 980 })).toBe(false);
  });
});

describe('lesson grading (TR-116: 1276)', () => {
  it('lesson 1276: 大元, 瀛国公 (繁简皆可), 1276 only', () => {
    const [a, b, c] = loadLesson('linan-1276.yaml').quiz as [
      WhichRegimeQuiz,
      NameAtTimeQuiz,
      ScrubToYearQuiz,
    ];
    const correct = a.options.map((_, choice) => gradeQuiz(a, { kind: 'which-regime', choice }));
    expect(correct.filter(Boolean)).toHaveLength(1);
    expect(answerText(a)).toBe('大元');
    expect(gradeQuiz(b, { kind: 'name-at-time', input: '瀛国公' })).toBe(true);
    expect(gradeQuiz(b, { kind: 'name-at-time', input: '瀛國公' })).toBe(true);
    expect(gradeQuiz(b, { kind: 'name-at-time', input: '伯颜' })).toBe(false);
    expect(gradeQuiz(c, { kind: 'scrub-to-year', year: 1276 })).toBe(true);
    expect(gradeQuiz(c, { kind: 'scrub-to-year', year: 1275 })).toBe(false);
    expect(gradeQuiz(c, { kind: 'scrub-to-year', year: 1273 })).toBe(false);
    expect(gradeQuiz(c, { kind: 'scrub-to-year', year: 1279 })).toBe(false);
  });
});

describe('lesson grading (TR-117: 1125)', () => {
  it('lesson 1125: 金, 天祚, 1125 only', () => {
    const [a, b, c] = loadLesson('mieliao-1125.yaml').quiz as [
      WhichRegimeQuiz,
      NameAtTimeQuiz,
      ScrubToYearQuiz,
    ];
    const correct = a.options.map((_, choice) => gradeQuiz(a, { kind: 'which-regime', choice }));
    expect(correct.filter(Boolean)).toHaveLength(1);
    expect(answerText(a)).toBe('金');
    expect(gradeQuiz(b, { kind: 'name-at-time', input: '天祚' })).toBe(true);
    expect(gradeQuiz(b, { kind: 'name-at-time', input: '耶律淳' })).toBe(false);
    expect(gradeQuiz(b, { kind: 'name-at-time', input: '张觉' })).toBe(false);
    expect(gradeQuiz(c, { kind: 'scrub-to-year', year: 1125 })).toBe(true);
    expect(gradeQuiz(c, { kind: 'scrub-to-year', year: 1122 })).toBe(false);
    expect(gradeQuiz(c, { kind: 'scrub-to-year', year: 1123 })).toBe(false);
    expect(gradeQuiz(c, { kind: 'scrub-to-year', year: 1127 })).toBe(false);
  });
});

describe('lesson grading (TR-118: 1227)', () => {
  it('accepts 南宋 / 宋史用字睍 / 1227, not Xia or a neighbouring event year', () => {
    const [a, b, c] = loadLesson('xia-1227.yaml').quiz as [
      WhichRegimeQuiz,
      NameAtTimeQuiz,
      ScrubToYearQuiz,
    ];
    expect(answerText(a)).toBe('南宋');
    expect(a.answer).toBe(1);
    expect(a.options.map((_, choice) => gradeQuiz(a, { kind: 'which-regime', choice }))).toEqual([
      false,
      true,
      false,
    ]);
    expect(gradeQuiz(b, { kind: 'name-at-time', input: '睍' })).toBe(true);
    for (const input of ['晛', '德旺', '献宗'])
      expect(gradeQuiz(b, { kind: 'name-at-time', input })).toBe(false);
    expect(gradeQuiz(c, { kind: 'scrub-to-year', year: 1227 })).toBe(true);
    for (const year of [1226, 1228, 1234, 1276])
      expect(gradeQuiz(c, { kind: 'scrub-to-year', year })).toBe(false);
  });
});

describe('lesson grading (TR-119: 1215 中都陷)', () => {
  it('accepts 蒙古（大元） / 汴 / 1215, not 金 or a neighbouring event year', () => {
    const [a, b, c] = loadLesson('zhongdu-1215.yaml').quiz as [
      WhichRegimeQuiz,
      NameAtTimeQuiz,
      ScrubToYearQuiz,
    ];
    expect(a.options).toEqual(['金', '蒙古（大元）', '南宋']);
    expect(a.answer).toBe(1);
    expect(a.options.map((_, choice) => gradeQuiz(a, { kind: 'which-regime', choice }))).toEqual([
      false,
      true,
      false,
    ]);
    expect(answerText(a)).toBe('蒙古（大元）');
    expect(String(a.explanation)).toContain('piece:khitan-liao-tan-m051b-nanjing-1111');
    expect(b.accept).toEqual(['汴']);
    expect(gradeQuiz(b, { kind: 'name-at-time', input: ' 汴 ' })).toBe(true);
    for (const input of ['南京', '汴京', '中都', ''])
      expect(gradeQuiz(b, { kind: 'name-at-time', input })).toBe(false);
    expect([c.answer, c.tolerance]).toEqual([1215, 0]);
    expect(gradeQuiz(c, { kind: 'scrub-to-year', year: 1215 })).toBe(true);
    for (const year of [1211, 1214, 1227, 1234])
      expect(gradeQuiz(c, { kind: 'scrub-to-year', year })).toBe(false);
    expect(answerText(c)).toBe('1215 年');
  });
});

describe('TR-169 five-dynasties-to-yuan quiz kinds', () => {
  const lesson = loadLesson('five-dynasties-to-yuan.yaml');
  const quizzes = (lesson.chapters ?? []).map((chapter) => chapter.quiz);

  it('exposes six chapter quizzes covering the three MVP kinds', () => {
    expect(quizzes).toHaveLength(6);
    expect(quizzes.map((quiz) => quiz.kind).sort()).toEqual(
      [
        'name-at-time',
        'scrub-to-year',
        'scrub-to-year',
        'which-regime',
        'which-regime',
        'which-regime',
      ].sort(),
    );
  });

  it('955 which-regime: 吴越 correct, 南唐 wrong', () => {
    const quiz = quizzes.find((item) => item.id === 'q-955-regime') as WhichRegimeQuiz;
    expect(quiz.options).toEqual(['南唐', '吴越', '后周', '闽']);
    expect(gradeQuiz(quiz, { kind: 'which-regime', choice: 1 })).toBe(true);
    expect(gradeQuiz(quiz, { kind: 'which-regime', choice: 0 })).toBe(false);
  });

  it('1129 name-at-time accepts 臨安府 and 临安府', () => {
    const quiz = quizzes.find((item) => item.id === 'q-1129-name') as NameAtTimeQuiz;
    expect(gradeQuiz(quiz, { kind: 'name-at-time', input: '臨安府' })).toBe(true);
    expect(gradeQuiz(quiz, { kind: 'name-at-time', input: '临安府' })).toBe(true);
    expect(gradeQuiz(quiz, { kind: 'name-at-time', input: '杭州' })).toBe(false);
  });

  it('1005 scrub-to-year tolerance ±2', () => {
    const quiz = quizzes.find((item) => item.id === 'q-1005-scrub') as ScrubToYearQuiz;
    expect(quiz.tolerance).toBe(2);
    expect(gradeQuiz(quiz, { kind: 'scrub-to-year', year: 1005 })).toBe(true);
    expect(gradeQuiz(quiz, { kind: 'scrub-to-year', year: 1003 })).toBe(true);
    expect(gradeQuiz(quiz, { kind: 'scrub-to-year', year: 1007 })).toBe(true);
    expect(gradeQuiz(quiz, { kind: 'scrub-to-year', year: 1002 })).toBe(false);
    expect(gradeQuiz(quiz, { kind: 'scrub-to-year', year: 1008 })).toBe(false);
  });
});
