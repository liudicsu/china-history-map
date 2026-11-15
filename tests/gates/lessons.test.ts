/**
 * TR-97 课程门禁（DESIGN §18、TASKS 3.6）：
 * 正例——仓库内全部课程 0 error，第一课 1111 的引文、年份、题目与地图说明锁定；
 * 负例——引文改一字、revid 不符、未冻结页、年份越出滑杆、题目答案不唯一、「」短引不在所引引文内等各自报错。
 */
import { readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import {
  checkLesson,
  defaultLessonContext,
  loadLessons,
  stripConversionMarkup,
} from '../../scripts/lib/lessons';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../..');
const lessonFile = 'data-src/lessons/liao-song-xia-1111.yaml';
const { context } = defaultLessonContext(repo);

function lesson(): Record<string, unknown> {
  return parse(readFileSync(join(repo, lessonFile), 'utf8')) as Record<string, unknown>;
}

function messages(data: unknown): string[] {
  return checkLesson(data, lessonFile, context).map((issue) => `${issue.path} ${issue.message}`);
}

type Mutable = Record<string, unknown> & {
  citations: Record<string, unknown>[];
  quiz: Record<string, unknown>[];
  paragraphs: Record<string, unknown>[];
};

describe('lessons gate (TR-97)', () => {
  it('all lessons in data-src/lessons pass with 0 errors', () => {
    const { lessons, issues } = loadLessons(repo);
    expect(issues.filter((issue) => issue.level === 'error')).toEqual([]);
    expect(lessons.map((item) => item.id)).toContain('liao-song-xia-1111');
  });

  it('lesson 1111: year, map note, three questions with unique answers', () => {
    const data = lesson() as Mutable;
    expect(data.t).toBe(1111);
    expect(data.aiGenerated).toBe(true);
    expect(String(data.mapNote)).toContain('图上疆域取自谭图 1111 年图幅');
    expect(data.quiz.map((item) => item.kind)).toEqual([
      'which-regime',
      'name-at-time',
      'scrub-to-year',
    ]);
    const [q1, q2, q3] = data.quiz;
    expect((q1.options as string[])[q1.answer as number]).toBe('辽');
    expect(q2.accept).toEqual(['贞观', '貞觀']);
    expect(q3.answer).toBe(1114);
    expect(q3.tolerance).toBe(0);
  });

  it('every citation quote occurs verbatim in its frozen page (after stripping -{x}-)', () => {
    const data = lesson() as Mutable;
    expect(data.citations.length).toBeGreaterThanOrEqual(10);
    for (const citation of data.citations) {
      const locator = citation.locator as { book: string; page: string; textBasis: string };
      const raw = readFileSync(
        join(repo, 'data-raw', 'wikisource', locator.book, `${locator.page}.txt`),
        'utf8',
      );
      expect(stripConversionMarkup(raw)).toContain(citation.quote as string);
      const pinned = context.pinned.get(`${locator.book}\u0000${locator.page}`);
      expect(locator.textBasis).toBe(`wikisource@${pinned?.revid}`);
    }
  });

  it('stripConversionMarkup only removes -{x}- markers', () => {
    expect(stripConversionMarkup('甲-{乙}-丙')).toBe('甲乙丙');
    expect(stripConversionMarkup('甲{乙}丙')).toBe('甲{乙}丙');
  });

  it('fails when a quote differs by one character', () => {
    const data = lesson() as Mutable;
    data.citations[0].quote = String(data.citations[0].quote).replace('鉤', '钩');
    expect(messages(data).some((line) => line.includes('未在冻结原文中逐字出现'))).toBe(true);
  });

  it('fails when the revid differs from the pinned revision', () => {
    const data = lesson() as Mutable;
    (data.citations[0].locator as Record<string, unknown>).textBasis = 'wikisource@1';
    expect(messages(data).some((line) => line.includes('revid 与冻结不一致'))).toBe(true);
  });

  it('fails when the page is not frozen', () => {
    const data = lesson() as Mutable;
    (data.citations[0].locator as Record<string, unknown>).page = '卷99';
    expect(messages(data).some((line) => line.includes('未冻结'))).toBe(true);
  });

  it('fails when the lesson year or scrub answer is outside the slider range 907–1368', () => {
    const early = lesson() as Mutable;
    early.t = 906;
    expect(messages(early).some((line) => line.startsWith('$.t '))).toBe(true);
    const late = lesson() as Mutable;
    late.quiz[2].answer = 1369;
    expect(messages(late).some((line) => line.startsWith('$.quiz[2].answer'))).toBe(true);
  });

  it('fails when a question has no single correct answer', () => {
    const outOfRange = lesson() as Mutable;
    outOfRange.quiz[0].answer = 4;
    expect(messages(outOfRange).some((line) => line.startsWith('$.quiz[0].answer'))).toBe(true);

    const duplicate = lesson() as Mutable;
    duplicate.quiz[0].options = ['北宋', '遼', '辽', '金'];
    expect(messages(duplicate).some((line) => line.includes('答案不唯一'))).toBe(true);

    const twoNames = lesson() as Mutable;
    twoNames.quiz[1].accept = ['贞观', '天庆'];
    expect(messages(twoNames).some((line) => line.includes('只有一个答案'))).toBe(true);

    const badTolerance = lesson() as Mutable;
    badTolerance.quiz[2].tolerance = -1;
    expect(messages(badTolerance).some((line) => line.startsWith('$.quiz[2].tolerance'))).toBe(
      true,
    );

    const badKind = lesson() as Mutable;
    badKind.quiz[0].kind = 'pick-on-map';
    expect(messages(badKind).some((line) => line.startsWith('$.quiz[0].kind'))).toBe(true);
  });

  it('fails when an inline 「」 quote is not inside the cited quotes', () => {
    const data = lesson() as Mutable;
    data.paragraphs[0].text = `${String(data.paragraphs[0].text)}「靖康元年」`;
    expect(messages(data).some((line) => line.includes('「靖康元年」不在本段所引引文之内'))).toBe(
      true,
    );
  });

  it('fails on unknown cite keys, unused citations and a missing aiGenerated flag', () => {
    const unknown = lesson() as Mutable;
    unknown.paragraphs[0].cites = ['no-such-key'];
    const lines = messages(unknown);
    expect(lines.some((line) => line.includes('不存在的引文 key'))).toBe(true);
    expect(lines.some((line) => line.includes('引文未被任何叙事段或题目引用'))).toBe(true);

    const unlabeled = lesson() as Mutable;
    delete unlabeled.aiGenerated;
    expect(messages(unlabeled).some((line) => line.startsWith('$.aiGenerated'))).toBe(true);
  });

  it('fails when the id does not match the file name', () => {
    const data = lesson() as Mutable;
    data.id = 'other';
    expect(messages(data).some((line) => line.startsWith('$.id'))).toBe(true);
  });
});
