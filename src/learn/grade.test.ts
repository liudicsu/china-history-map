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
