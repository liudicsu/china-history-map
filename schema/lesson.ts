/**
 * 学习层课程模型（DESIGN §18、TASKS 3.6；TR-97 第一步，TR-169 章节扩展）。
 *
 * 一课 = 一张图（年份 t + 镜头 camera，沿用 DESIGN §8.2 章节字段名）+ 若干叙事段 + 若干题。
 * 题型沿用 DESIGN §18 的 MVP 三种：`which-regime`（选择）、`name-at-time`（填空，接受繁简异体）、
 * `scrub-to-year`（拖时间轴到某年，容差 ±tolerance）。
 * 引文 `citations[]` 用 `{ quote, locator: { book, page, textBasis: wikisource@<revid> } }`，
 * 与 quotes / locators 门禁同一套写法；`sources[]` 引用 bibliography / datasets 已登记的 id。
 * 数据源：`data-src/lessons/<id>.yaml`；构建产物：`public/data/core/lessons.json`。
 *
 * TR-169：一门课亦可 = 5–8 章（复用 §8 的 id/t/title/camera），每章末 1 道地图题。
 * `chapters` 可选；缺省时保持 TR-97 平结构（paragraphs + quiz），现有 14 门课不变。
 */

export const LESSON_QUIZ_KINDS = ['which-regime', 'name-at-time', 'scrub-to-year'] as const;
export type LessonQuizKind = (typeof LESSON_QUIZ_KINDS)[number];

export interface LessonCamera {
  center: [number, number];
  zoom: number;
}

export interface LessonLocator {
  book: string;
  page: string;
  /** `wikisource@<revid>`，必须等于 data-src/wikisource-books.yaml 中该页锁定的 revid。 */
  textBasis: string;
}

export interface LessonCitation {
  key: string;
  label: string;
  /** 已冻结维基文库页原文，去 `-{x}-` 后逐字照录。 */
  quote: string;
  locator: LessonLocator;
}

export interface LessonParagraph {
  title?: string;
  text: string;
  cites: string[];
}

interface LessonQuizBase {
  id: string;
  prompt: string;
  explanation: string;
  cites: string[];
}

export interface WhichRegimeQuiz extends LessonQuizBase {
  kind: 'which-regime';
  options: string[];
  /** options 下标，唯一正确项。 */
  answer: number;
}

export interface NameAtTimeQuiz extends LessonQuizBase {
  kind: 'name-at-time';
  /** 同一个答案的繁简写法；按繁简归一后必须只有一个答案。 */
  accept: string[];
}

export interface ScrubToYearQuiz extends LessonQuizBase {
  kind: 'scrub-to-year';
  answer: number;
  tolerance: number;
}

export type LessonQuiz = WhichRegimeQuiz | NameAtTimeQuiz | ScrubToYearQuiz;

export interface LessonSourceRef {
  id: string;
  license: string;
  kind: string;
  note?: string;
}

/** DESIGN §8.2 / §18：章 = id + t + title + camera + 叙事 + 章末 1 题。 */
export interface LessonChapter {
  id: string;
  title: string;
  t: number;
  camera: LessonCamera;
  /** 本章地图说明；缺省时沿用课级 mapNote。 */
  mapNote?: string;
  paragraphs: LessonParagraph[];
  /** 每章恰好 1 道地图题。 */
  quiz: LessonQuiz;
}

export interface Lesson {
  id: string;
  title: string;
  t: number;
  camera: LessonCamera;
  aiGenerated: true;
  summary: string;
  mapNote: string;
  paragraphs: LessonParagraph[];
  quiz: LessonQuiz[];
  citations: LessonCitation[];
  sources: LessonSourceRef[];
  /** TR-169：可选章节；有则 UI 按章浏览，quiz/paragraphs 由构建侧展平以兼容旧消费者。 */
  chapters?: LessonChapter[];
}

/** 构建产物 public/data/core/lessons.json。 */
export interface LessonsBundle {
  aiGenerated: true;
  lessons: Lesson[];
}

/**
 * 章课展平：进度 / 判分仍读 top-level quiz[]。
 * 仅拼接各章已有叙事与题目，不插入无 cite 的占位段。
 */
export function flattenLessonChapters(lesson: Lesson): Pick<Lesson, 'paragraphs' | 'quiz'> {
  const chapters = lesson.chapters;
  if (!chapters || chapters.length === 0) {
    return { paragraphs: lesson.paragraphs ?? [], quiz: lesson.quiz ?? [] };
  }
  return {
    paragraphs: chapters.flatMap((chapter) => chapter.paragraphs),
    quiz: chapters.map((chapter) => chapter.quiz),
  };
}
