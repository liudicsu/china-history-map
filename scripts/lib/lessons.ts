/**
 * 课程校验与构建共用逻辑（DESIGN §18、TASKS 3.6；TR-97）。
 *
 * 校验项：
 * - id 与文件名一致；t 与 scrub-to-year 答案落在滑杆范围 YEAR_RANGE（907–1368）内；camera 合法；aiGenerated: true；
 * - 引文：locator.textBasis 等于 wikisource-books.yaml 中该页锁定的 revid；data-raw 原文 sha256 等于锁定 sha256；
 *   quote 在原文（只去掉 -{x}- 转换标记）中逐字出现；
 * - 叙事段 / 题目引用的 citation key 都存在，每条引文至少被引用一次；
 * - 叙事、题干、讲解中「」内的短引按繁简归一后必须落在本段 / 本题所引引文之内；
 * - 每题唯一答案：which-regime 选项互异且 answer 为合法下标；name-at-time 的 accept 繁简归一后只有一个答案；
 *   scrub-to-year 只有一个 answer 年份，容差为非负整数且不越出滑杆范围。
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { MVP_RANGE } from '../../src/config';
import { normalizeText } from '../validate/quotes';
import { ROOT_DIR, displayPath, isRecord, parseDataFileResult } from './io';
import type { Issue } from './issues';
import { checkReaderJargon } from './reader-jargon';
import { LESSON_QUIZ_KINDS, flattenLessonChapters, type Lesson } from '../../schema/lesson';
import { sortLessonsByYear } from '../../src/learn/order';

export const LESSON_YEAR_RANGE: readonly [number, number] = [MVP_RANGE[0], MVP_RANGE[1] - 1];
export const LESSONS_DIR = 'data-src/lessons';
export const LESSONS_BUNDLE = 'public/data/core/lessons.json';

const TEXT_BASIS = /^wikisource@(\d+)$/;
const KEY_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
const INLINE_QUOTE = /「([^「」]+)」/g;

export interface PinnedPage {
  revid: number;
  sha256?: string;
}

export interface LessonCheckContext {
  /** `书名\u0000页名` → 锁定 revid / sha256（书名用 books.yaml 的 title，页名用 name 或短页名）。 */
  pinned: Map<string, PinnedPage>;
  /** data-raw/wikisource 根目录。 */
  rawDir: string;
  /** 可选只读回退目录（默认仓库已提交的 data-src/wikisource-frozen）。 */
  fallbackRawDir?: string;
  yearRange?: readonly [number, number];
}

export function resolveLessonRawPath(
  context: Pick<LessonCheckContext, 'rawDir' | 'fallbackRawDir'>,
  book: string,
  page: string,
): string {
  const rawPath = join(context.rawDir, book, `${page}.txt`);
  if (existsSync(rawPath)) return rawPath;
  if (context.fallbackRawDir) {
    const frozenPath = join(context.fallbackRawDir, book, `${page}.txt`);
    if (existsSync(frozenPath)) return frozenPath;
  }
  return rawPath;
}

export function pinnedKey(book: string, page: string): string {
  return `${book}\u0000${page}`;
}

/** 去掉维基文库繁简转换标记 `-{x}-`，其余字符原样保留。 */
export function stripConversionMarkup(text: string): string {
  return text.replace(/-\{([^{}]*)\}-/g, '$1');
}

export function loadPinnedPages(booksPath: string): {
  pinned: Map<string, PinnedPage>;
  issue?: Issue;
} {
  const pinned = new Map<string, PinnedPage>();
  const result = parseDataFileResult(booksPath);
  if (result.issue) return { pinned, issue: result.issue };
  const books = Array.isArray(result.data) ? result.data : [];
  for (const book of books) {
    if (!isRecord(book) || typeof book.title !== 'string' || !Array.isArray(book.pages)) continue;
    if (book.noText === true) continue;
    const prefix = typeof book.wikisourceTitle === 'string' ? `${book.wikisourceTitle}/` : null;
    for (const page of book.pages) {
      if (!isRecord(page) || typeof page.name !== 'string' || typeof page.revid !== 'number')
        continue;
      const entry: PinnedPage = { revid: page.revid };
      if (typeof page.sha256 === 'string') entry.sha256 = page.sha256;
      pinned.set(pinnedKey(book.title, page.name), entry);
      if (
        prefix &&
        typeof page.wikisourceTitle === 'string' &&
        page.wikisourceTitle.startsWith(prefix)
      ) {
        pinned.set(pinnedKey(book.title, page.wikisourceTitle.slice(prefix.length)), entry);
      }
    }
  }
  return { pinned };
}

export function defaultLessonContext(rootDir: string = ROOT_DIR): {
  context: LessonCheckContext;
  issues: Issue[];
} {
  const { pinned, issue } = loadPinnedPages(join(rootDir, 'data-src', 'wikisource-books.yaml'));
  return {
    context: {
      pinned,
      rawDir: join(rootDir, 'data-raw', 'wikisource'),
      fallbackRawDir: join(rootDir, 'data-src', 'wikisource-frozen'),
    },
    issues: issue ? [issue] : [],
  };
}

export function lessonFilePaths(rootDir: string = ROOT_DIR): string[] {
  const dir = join(rootDir, LESSONS_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => ['.yaml', '.yml'].includes(extname(name).toLowerCase()))
    .sort()
    .map((name) => join(dir, name));
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function inRange(year: unknown, range: readonly [number, number]): year is number {
  return Number.isInteger(year) && (year as number) >= range[0] && (year as number) <= range[1];
}

const rawCache = new Map<string, string | null>();

function readRaw(path: string): string | null {
  if (!rawCache.has(path)) rawCache.set(path, existsSync(path) ? readFileSync(path, 'utf8') : null);
  return rawCache.get(path) ?? null;
}

/**
 * Check one lesson document. `file` is the display path; the expected id is the
 * file's basename without extension (pass `expectedId` to override in tests).
 */
export function checkLesson(
  data: unknown,
  file: string,
  context: LessonCheckContext,
  expectedId: string = basename(file, extname(file)),
): Issue[] {
  const issues: Issue[] = [];
  const range = context.yearRange ?? LESSON_YEAR_RANGE;
  const push = (path: string, message: string): void => {
    issues.push({ level: 'error', file, path, message });
  };

  if (!isRecord(data)) {
    push('$', '课程文件须为对象');
    return issues;
  }

  if (data.id !== expectedId) push('$.id', `课程 id 须与文件名一致：期望 ${expectedId}`);
  if (!isNonEmptyString(data.title)) push('$.title', '缺少标题');
  else checkReaderJargon(data.title, file, '$.title', issues);
  if (!isNonEmptyString(data.summary)) push('$.summary', '缺少导语 summary');
  else checkReaderJargon(data.summary, file, '$.summary', issues);
  if (!isNonEmptyString(data.mapNote)) push('$.mapNote', '缺少地图说明 mapNote');
  else checkReaderJargon(data.mapNote, file, '$.mapNote', issues);
  if (data.aiGenerated !== true)
    push('$.aiGenerated', '课程须标 aiGenerated: true（DESIGN §17 C7）');
  if (!inRange(data.t, range))
    push('$.t', `年份 t 须为 ${range[0]}–${range[1]} 之间的整数（滑杆范围）`);

  const camera = data.camera;
  if (!isRecord(camera) || !Array.isArray(camera.center) || camera.center.length !== 2) {
    push('$.camera', 'camera 须为 { center: [lng, lat], zoom }');
  } else {
    const [lng, lat] = camera.center as unknown[];
    if (typeof lng !== 'number' || lng < -180 || lng > 180) push('$.camera.center[0]', '经度越界');
    if (typeof lat !== 'number' || lat < -85 || lat > 85) push('$.camera.center[1]', '纬度越界');
    if (typeof camera.zoom !== 'number' || camera.zoom < 0 || camera.zoom > 22)
      push('$.camera.zoom', 'zoom 须在 0–22');
  }

  // —— 引文 ——
  const quotesByKey = new Map<string, string>();
  const citations = Array.isArray(data.citations) ? data.citations : [];
  if (citations.length === 0) push('$.citations', '至少要有一条引文');
  citations.forEach((citation, index) => {
    const path = `$.citations[${index}]`;
    if (!isRecord(citation)) {
      push(path, '引文须为对象');
      return;
    }
    const key = citation.key;
    if (typeof key !== 'string' || !KEY_PATTERN.test(key)) {
      push(`${path}.key`, '引文 key 须为小写字母、数字、连字符');
      return;
    }
    if (quotesByKey.has(key)) push(`${path}.key`, `引文 key 重复：${key}`);
    if (!isNonEmptyString(citation.label)) push(`${path}.label`, '缺少出处标签 label');
    else checkReaderJargon(citation.label, file, `${path}.label`, issues);
    const quote = citation.quote;
    if (!isNonEmptyString(quote)) {
      push(`${path}.quote`, '缺少引文 quote');
      return;
    }
    quotesByKey.set(key, quote);

    const locator = citation.locator;
    if (!isRecord(locator) || !isNonEmptyString(locator.book) || !isNonEmptyString(locator.page)) {
      push(`${path}.locator`, 'locator 须为 { book, page, textBasis }');
      return;
    }
    const basis = typeof locator.textBasis === 'string' ? TEXT_BASIS.exec(locator.textBasis) : null;
    if (!basis) {
      push(`${path}.locator.textBasis`, 'textBasis 须为 wikisource@<revid>');
      return;
    }
    const pinned = context.pinned.get(pinnedKey(locator.book, locator.page));
    if (!pinned) {
      push(`${path}.locator`, `引用的维基文库页未冻结：${locator.book}/${locator.page}`);
      return;
    }
    if (pinned.revid !== Number(basis[1])) {
      push(
        `${path}.locator.textBasis`,
        `revid 与冻结不一致：${locator.book}/${locator.page} 锁定 ${pinned.revid}，引用 ${basis[1]}`,
      );
      return;
    }
    if (
      locator.book.includes('/') ||
      locator.book.includes('..') ||
      locator.page.includes('/') ||
      locator.page.includes('..')
    ) {
      push(`${path}.locator`, 'locator 含非法路径字符');
      return;
    }
    const rawPath = resolveLessonRawPath(context, locator.book, locator.page);
    const raw = readRaw(rawPath);
    if (raw === null) {
      push(
        `${path}.locator`,
        `缺少冻结原文 ${displayPath(rawPath)}（干净检出请先 npm run data:fetch）`,
      );
      return;
    }
    if (pinned.sha256) {
      const sha = createHash('sha256').update(raw, 'utf8').digest('hex');
      if (sha !== pinned.sha256) {
        push(
          `${path}.locator`,
          `原文 sha256 与冻结不符：${locator.book}/${locator.page}（${sha}）`,
        );
        return;
      }
    }
    if (!stripConversionMarkup(raw).includes(quote)) {
      push(
        `${path}.quote`,
        `引文未在冻结原文中逐字出现：${locator.book}/${locator.page}「${quote}」`,
      );
    }
  });

  const used = new Set<string>();
  const checkCites = (cites: unknown, path: string): string[] => {
    if (!isStringArray(cites) || cites.length === 0) {
      push(`${path}.cites`, '至少引用一条引文');
      return [];
    }
    for (const [index, key] of cites.entries()) {
      used.add(key);
      if (!quotesByKey.has(key)) push(`${path}.cites[${index}]`, `引用了不存在的引文 key：${key}`);
    }
    return cites;
  };
  const checkInlineQuotes = (text: unknown, cites: string[], path: string): void => {
    if (typeof text !== 'string') return;
    const pool = cites
      .map((key) => quotesByKey.get(key))
      .filter((quote): quote is string => typeof quote === 'string')
      .map((quote) => normalizeText(quote));
    for (const match of text.matchAll(INLINE_QUOTE)) {
      const needle = normalizeText(match[1]);
      if (needle.length === 0 || !pool.some((quote) => quote.includes(needle))) {
        push(path, `「${match[1]}」不在本段所引引文之内`);
      }
    }
  };

  const checkParagraph = (paragraph: unknown, path: string): void => {
    if (!isRecord(paragraph) || !isNonEmptyString(paragraph.text)) {
      push(path, '叙事段须有 text');
      return;
    }
    if (typeof paragraph.title === 'string') {
      checkReaderJargon(paragraph.title, file, `${path}.title`, issues);
    }
    checkReaderJargon(paragraph.text, file, `${path}.text`, issues);
    const cites = checkCites(paragraph.cites, path);
    checkInlineQuotes(paragraph.text, cites, `${path}.text`);
  };

  const checkQuizItem = (item: unknown, path: string, quizIds: Set<string>): void => {
    if (!isRecord(item)) {
      push(path, '题目须为对象');
      return;
    }
    if (typeof item.id !== 'string' || !KEY_PATTERN.test(item.id))
      push(`${path}.id`, '题目 id 不合法');
    else if (quizIds.has(item.id)) push(`${path}.id`, `题目 id 重复：${item.id}`);
    else quizIds.add(item.id);
    if (!isNonEmptyString(item.prompt)) push(`${path}.prompt`, '缺少题干');
    else checkReaderJargon(item.prompt, file, `${path}.prompt`, issues);
    if (!isNonEmptyString(item.explanation)) push(`${path}.explanation`, '缺少讲解');
    else checkReaderJargon(item.explanation, file, `${path}.explanation`, issues);
    const cites = checkCites(item.cites, path);
    checkInlineQuotes(item.prompt, cites, `${path}.prompt`);
    checkInlineQuotes(item.explanation, cites, `${path}.explanation`);

    switch (item.kind) {
      case 'which-regime': {
        const options = item.options;
        if (
          !isStringArray(options) ||
          options.length < 2 ||
          options.some((option) => option.trim() === '')
        ) {
          push(`${path}.options`, 'which-regime 至少两个非空选项');
          break;
        }
        options.forEach((option, oIdx) =>
          checkReaderJargon(option, file, `${path}.options[${oIdx}]`, issues),
        );
        const normalized = options.map((option) => normalizeText(option));
        if (new Set(normalized).size !== normalized.length)
          push(`${path}.options`, '选项（繁简归一后）重复，答案不唯一');
        if (
          !Number.isInteger(item.answer) ||
          (item.answer as number) < 0 ||
          (item.answer as number) >= options.length
        ) {
          push(`${path}.answer`, 'answer 须为选项下标（唯一正确项）');
        }
        break;
      }
      case 'name-at-time': {
        const accept = item.accept;
        if (
          !isStringArray(accept) ||
          accept.length === 0 ||
          accept.some((value) => value.trim() === '')
        ) {
          push(`${path}.accept`, 'name-at-time 须给出 accept（同一答案的繁简写法）');
          break;
        }
        // 「姪」是「侄」的异体字，OpenCC 繁→简不折叠；仅在 accept 唯一性判定中视为同一答案（TR-218 P2-4）。
        const answers = new Set(accept.map((value) => normalizeText(value).replaceAll('姪', '侄')));
        if (answers.size !== 1)
          push(`${path}.accept`, `accept 繁简归一后须只有一个答案，现有 ${answers.size} 个`);
        break;
      }
      case 'scrub-to-year': {
        if (!inRange(item.answer, range)) {
          push(`${path}.answer`, `answer 须为 ${range[0]}–${range[1]} 之间的整数（滑杆范围）`);
          break;
        }
        const tolerance = item.tolerance;
        if (!Number.isInteger(tolerance) || (tolerance as number) < 0) {
          push(`${path}.tolerance`, 'tolerance 须为非负整数');
          break;
        }
        const answer = item.answer;
        if (
          answer - (tolerance as number) < range[0] ||
          answer + (tolerance as number) > range[1]
        ) {
          push(`${path}.tolerance`, '答案 ± 容差越出滑杆范围');
        }
        break;
      }
      default:
        push(`${path}.kind`, `题型须为 ${LESSON_QUIZ_KINDS.join(' / ')}`);
    }
  };

  const checkCameraAt = (camera: unknown, path: string): void => {
    if (!isRecord(camera) || !Array.isArray(camera.center) || camera.center.length !== 2) {
      push(path, 'camera 须为 { center: [lng, lat], zoom }');
      return;
    }
    const [lng, lat] = camera.center as unknown[];
    if (typeof lng !== 'number' || lng < -180 || lng > 180) push(`${path}.center[0]`, '经度越界');
    if (typeof lat !== 'number' || lat < -85 || lat > 85) push(`${path}.center[1]`, '纬度越界');
    if (typeof camera.zoom !== 'number' || camera.zoom < 0 || camera.zoom > 22)
      push(`${path}.zoom`, 'zoom 须在 0–22');
  };

  // —— 叙事 / 章节（TR-169：chapters 可选；有则每章 1 题，平结构仍兼容）——
  const chapters = Array.isArray(data.chapters) ? data.chapters : [];
  const quizIds = new Set<string>();
  if (chapters.length > 0) {
    if (chapters.length < 5 || chapters.length > 8) {
      push('$.chapters', '章课须有 5–8 章（DESIGN §18）');
    }
    const chapterIds = new Set<string>();
    chapters.forEach((chapter, index) => {
      const path = `$.chapters[${index}]`;
      if (!isRecord(chapter)) {
        push(path, '章节须为对象');
        return;
      }
      if (typeof chapter.id !== 'string' || !KEY_PATTERN.test(chapter.id))
        push(`${path}.id`, '章节 id 不合法');
      else if (chapterIds.has(chapter.id)) push(`${path}.id`, `章节 id 重复：${chapter.id}`);
      else chapterIds.add(chapter.id);
      if (!isNonEmptyString(chapter.title)) push(`${path}.title`, '缺少章节标题');
      else checkReaderJargon(chapter.title, file, `${path}.title`, issues);
      if (typeof chapter.mapNote === 'string') {
        checkReaderJargon(chapter.mapNote, file, `${path}.mapNote`, issues);
      }
      if (!inRange(chapter.t, range))
        push(`${path}.t`, `年份 t 须为 ${range[0]}–${range[1]} 之间的整数（滑杆范围）`);
      checkCameraAt(chapter.camera, `${path}.camera`);
      const paragraphs = Array.isArray(chapter.paragraphs) ? chapter.paragraphs : [];
      if (paragraphs.length === 0) push(`${path}.paragraphs`, '每章至少要有一段叙事');
      paragraphs.forEach((paragraph, pIndex) =>
        checkParagraph(paragraph, `${path}.paragraphs[${pIndex}]`),
      );
      if (!isRecord(chapter.quiz)) push(`${path}.quiz`, '每章须有恰好一道题（对象，非数组）');
      else checkQuizItem(chapter.quiz, `${path}.quiz`, quizIds);
    });
  } else {
    const paragraphs = Array.isArray(data.paragraphs) ? data.paragraphs : [];
    if (paragraphs.length === 0) push('$.paragraphs', '至少要有一段叙事');
    paragraphs.forEach((paragraph, index) => checkParagraph(paragraph, `$.paragraphs[${index}]`));

    const quiz = Array.isArray(data.quiz) ? data.quiz : [];
    if (quiz.length === 0) push('$.quiz', '至少要有一道题');
    quiz.forEach((item, index) => checkQuizItem(item, `$.quiz[${index}]`, quizIds));
  }

  for (const key of quotesByKey.keys()) {
    if (!used.has(key)) push('$.citations', `引文未被任何叙事段或题目引用：${key}`);
  }

  // —— 来源 ——
  const sources = Array.isArray(data.sources) ? data.sources : [];
  if (sources.length === 0) push('$.sources', '至少登记一个来源');
  sources.forEach((source, index) => {
    if (!isRecord(source) || !isNonEmptyString(source.id) || !isNonEmptyString(source.license)) {
      push(`$.sources[${index}]`, '来源须有 id 与 license');
    }
    if (isRecord(source)) checkReaderJargon(source.note, file, `$.sources[${index}].note`, issues);
  });

  return issues;
}

export interface LoadedLessons {
  lessons: Lesson[];
  issues: Issue[];
}

/** Parse and validate every lesson under data-src/lessons; only valid lessons are returned, sorted by year t (TR-98). */
export function loadLessons(rootDir: string = ROOT_DIR): LoadedLessons {
  const files = lessonFilePaths(rootDir);
  if (files.length === 0 && Boolean(process.env.VALIDATE_ROOT)) return { lessons: [], issues: [] };
  const { context, issues } = defaultLessonContext(rootDir);
  const lessons: Lesson[] = [];
  const ids = new Set<string>();
  for (const filePath of files) {
    const file = displayPath(filePath, rootDir);
    const result = parseDataFileResult(filePath, rootDir);
    if (result.issue) {
      issues.push(result.issue);
      continue;
    }
    const lessonIssues = checkLesson(result.data, file, context);
    issues.push(...lessonIssues);
    if (lessonIssues.some((issue) => issue.level === 'error')) continue;
    const lesson = result.data as Lesson;
    if (ids.has(lesson.id)) {
      issues.push({ level: 'error', file, path: '$.id', message: `课程 id 重复：${lesson.id}` });
      continue;
    }
    ids.add(lesson.id);
    if (lesson.chapters && lesson.chapters.length > 0) {
      const flat = flattenLessonChapters(lesson);
      lesson.paragraphs = flat.paragraphs;
      lesson.quiz = flat.quiz;
    }
    lessons.push(lesson);
  }
  return { lessons: sortLessonsByYear(lessons), issues };
}
