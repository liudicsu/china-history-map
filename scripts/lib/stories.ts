/**
 * Story load + validate (DESIGN §8.2, TASKS M3 3.3; TR-166).
 * Shared by scripts/build/stories.ts and accept tests.
 */
import { existsSync, readdirSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import {
  STORY_ANIMATE_KINDS,
  type StoriesBundle,
  type Story,
  type StoryAnimateKind,
  type StoryChapter,
} from '../../schema/story';
import { checkQuote, parseLocatorValue } from '../validate/quotes';
import { ROOT_DIR, displayPath, isRecord, parseDataFileResult } from './io';
import type { Issue } from './issues';
import { checkReaderJargon } from './reader-jargon';

export const STORIES_DIR = 'data-src/stories';
export const STORIES_BUNDLE = 'public/data/core/stories.json';
/** 内部测试夹具专题 ID：仅用于单测验证引擎，绝不写入生产 stories.json。 */
export const FIXTURE_STORY_IDS: ReadonlySet<string> = new Set(['engine-smoke']);

export function isFixtureStoryId(id: string): boolean {
  return FIXTURE_STORY_IDS.has(id);
}

const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
const ENTITY_REF = /^[a-z][a-z0-9-]*:[A-Za-z0-9_.:-]+$/;

export function storyFilePaths(rootDir: string = ROOT_DIR): string[] {
  const dir = join(rootDir, STORIES_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => ['.yaml', '.yml'].includes(extname(name).toLowerCase()))
    .sort()
    .map((name) => join(dir, name));
}

function issue(
  file: string,
  path: string,
  message: string,
  level: Issue['level'] = 'error',
): Issue {
  return { level, file, path, message };
}

function asCamera(value: unknown, file: string, path: string, issues: Issue[]): boolean {
  if (!isRecord(value)) {
    issues.push(issue(file, path, 'camera 必须为对象'));
    return false;
  }
  if (
    !Array.isArray(value.center) ||
    value.center.length !== 2 ||
    typeof value.center[0] !== 'number' ||
    typeof value.center[1] !== 'number'
  ) {
    issues.push(issue(file, `${path}.center`, 'camera.center 必须为 [lng, lat]'));
    return false;
  }
  if (typeof value.zoom !== 'number' || !Number.isFinite(value.zoom)) {
    issues.push(issue(file, `${path}.zoom`, 'camera.zoom 必须为有限数字'));
    return false;
  }
  return true;
}

function quoteRootCandidates(rootDir: string): string[] {
  return [
    join(rootDir, 'data-raw', 'wikisource'),
    join(rootDir, 'data-src', 'wikisource-frozen'),
    join(rootDir, 'tests', 'fixtures', 'wikisource'),
  ];
}

function checkStoryQuote(
  text: string,
  locator: unknown,
  file: string,
  path: string,
  rootDir: string,
  issues: Issue[],
): void {
  const loc = parseLocatorValue(locator);
  if (!loc) {
    issues.push(issue(file, `${path}.locator`, 'quote.locator 无法解析'));
    return;
  }
  let lastReason = 'missing-file';
  for (const root of quoteRootCandidates(rootDir)) {
    if (!existsSync(root)) continue;
    const result = checkQuote(text, loc, root);
    if (result.ok) return;
    lastReason = result.reason ?? lastReason;
  }
  issues.push(issue(file, path, `quote 未通过 quotes.ts（${lastReason}）：${text.slice(0, 40)}`));
}

export function validateStory(raw: unknown, file: string, rootDir: string = ROOT_DIR): Issue[] {
  const issues: Issue[] = [];
  if (!isRecord(raw)) {
    return [issue(file, '$', 'story 根必须为对象')];
  }
  if (typeof raw.id !== 'string' || !ID_PATTERN.test(raw.id)) {
    issues.push(issue(file, '$.id', 'id 必须匹配 [a-z0-9-]+'));
  } else if (basename(file).replace(/\.(ya?ml)$/i, '') !== raw.id) {
    issues.push(
      issue(
        file,
        '$.id',
        `id 必须与文件名一致（期望 ${basename(file).replace(/\.(ya?ml)$/i, '')}）`,
      ),
    );
  }
  const isFixture = typeof raw.id === 'string' && isFixtureStoryId(raw.id);
  if (typeof raw.title !== 'string' || raw.title.trim() === '') {
    issues.push(issue(file, '$.title', 'title 必填'));
  } else if (!isFixture) {
    checkReaderJargon(raw.title, file, '$.title', issues);
  }
  if (!isFixture && typeof raw.summary === 'string') {
    checkReaderJargon(raw.summary, file, '$.summary', issues);
  }
  if (raw.aiGenerated !== true) {
    issues.push(issue(file, '$.aiGenerated', 'aiGenerated 必须为字面量 true'));
  }
  if (raw.cover !== undefined) {
    if (!isRecord(raw.cover) || typeof raw.cover.t !== 'number') {
      issues.push(issue(file, '$.cover', 'cover 需含数字 t 与 camera'));
    } else {
      asCamera(raw.cover.camera, file, '$.cover.camera', issues);
    }
  }
  if (!Array.isArray(raw.chapters) || raw.chapters.length < 1) {
    issues.push(issue(file, '$.chapters', '至少一章'));
    return issues;
  }
  const seen = new Set<string>();
  raw.chapters.forEach((chapter, index) => {
    const path = `$.chapters[${index}]`;
    if (!isRecord(chapter)) {
      issues.push(issue(file, path, 'chapter 必须为对象'));
      return;
    }
    if (typeof chapter.id !== 'string' || !ID_PATTERN.test(chapter.id)) {
      issues.push(issue(file, `${path}.id`, 'chapter.id 非法'));
    } else if (seen.has(chapter.id)) {
      issues.push(issue(file, `${path}.id`, `重复 chapter.id ${chapter.id}`));
    } else {
      seen.add(chapter.id);
    }
    if (typeof chapter.t !== 'number' || !Number.isFinite(chapter.t)) {
      issues.push(issue(file, `${path}.t`, 'chapter.t 必填数字'));
    }
    if (typeof chapter.title !== 'string' || chapter.title.trim() === '') {
      issues.push(issue(file, `${path}.title`, 'chapter.title 必填'));
    } else if (!isFixture) {
      checkReaderJargon(chapter.title, file, `${path}.title`, issues);
    }
    if (typeof chapter.text !== 'string' || chapter.text.trim() === '') {
      issues.push(issue(file, `${path}.text`, 'chapter.text 必填'));
    } else {
      if (!isFixture) {
        checkReaderJargon(chapter.text, file, `${path}.text`, issues);
      }
      if ([...chapter.text].length > 60) {
        issues.push(
          issue(file, `${path}.text`, 'chapter.text 建议 ≤ 60 字（DESIGN §8.2）', 'warn'),
        );
      }
    }
    asCamera(chapter.camera, file, `${path}.camera`, issues);
    for (const key of ['show', 'dim'] as const) {
      const list = chapter[key];
      if (list === undefined) continue;
      if (!Array.isArray(list)) {
        issues.push(issue(file, `${path}.${key}`, `${key} 必须为数组`));
        continue;
      }
      for (const [i, ref] of list.entries()) {
        if (typeof ref !== 'string' || !ENTITY_REF.test(ref)) {
          issues.push(issue(file, `${path}.${key}[${i}]`, `${key} 项须为 entity ref`));
        }
      }
    }
    if (chapter.animate !== undefined) {
      if (!Array.isArray(chapter.animate)) {
        issues.push(issue(file, `${path}.animate`, 'animate 必须为数组'));
      } else {
        chapter.animate.forEach((step, i) => {
          if (!isRecord(step)) {
            issues.push(issue(file, `${path}.animate[${i}]`, 'animate 项必须为对象'));
            return;
          }
          if (typeof step.entity !== 'string' || !ENTITY_REF.test(step.entity)) {
            issues.push(issue(file, `${path}.animate[${i}].entity`, 'animate.entity 非法'));
          }
          if (
            typeof step.kind !== 'string' ||
            !(STORY_ANIMATE_KINDS as readonly string[]).includes(step.kind)
          ) {
            issues.push(
              issue(
                file,
                `${path}.animate[${i}].kind`,
                `animate.kind 必须为 ${STORY_ANIMATE_KINDS.join('|')}`,
              ),
            );
          }
        });
      }
    }
    if (chapter.quote !== undefined) {
      if (!isRecord(chapter.quote) || typeof chapter.quote.text !== 'string') {
        issues.push(issue(file, `${path}.quote`, 'quote 须含 text'));
      } else {
        const locator = chapter.quote.locator ?? chapter.quote.source;
        checkStoryQuote(chapter.quote.text, locator, file, `${path}.quote`, rootDir, issues);
      }
    }
    const storyId = typeof raw.id === 'string' ? raw.id : '';
    const requireSources = storyId !== 'engine-smoke';
    if (requireSources) {
      if (!Array.isArray(chapter.sources) || chapter.sources.length < 1) {
        issues.push(issue(file, `${path}.sources`, '正式专题每章 sources 必填（TASKS 3.4）'));
      }
    } else if (chapter.sources !== undefined && !Array.isArray(chapter.sources)) {
      issues.push(issue(file, `${path}.sources`, 'sources 必须为数组'));
    }
    if (chapter.aiGenerated !== undefined && chapter.aiGenerated !== true) {
      issues.push(issue(file, `${path}.aiGenerated`, 'aiGenerated 若出现必须为 true'));
    }
  });
  return issues;
}

export function loadStories(rootDir: string = ROOT_DIR): {
  stories: Story[];
  issues: Issue[];
} {
  const issues: Issue[] = [];
  const stories: Story[] = [];
  for (const abs of storyFilePaths(rootDir)) {
    const file = displayPath(abs, rootDir);
    const parsed = parseDataFileResult(abs, rootDir);
    if (parsed.issue) {
      issues.push(parsed.issue);
      continue;
    }
    const fileIssues = validateStory(parsed.data, file, rootDir);
    issues.push(...fileIssues);
    if (fileIssues.some((item) => item.level === 'error')) continue;
    stories.push(parsed.data as Story);
  }
  return { stories, issues };
}

export interface BuildStoriesBundleOptions {
  /** 默认 false：排除内部测试夹具（如 engine-smoke），仅输出正式专题。 */
  includeFixtures?: boolean;
}

export function buildStoriesBundle(
  stories: Story[],
  options: BuildStoriesBundleOptions = {},
): StoriesBundle {
  const includeFixtures = options.includeFixtures === true;
  const filtered = includeFixtures ? stories : stories.filter((s) => !isFixtureStoryId(s.id));
  return { stories: [...filtered].sort((a, b) => a.id.localeCompare(b.id)) };
}

export function isAnimateKind(value: string): value is StoryAnimateKind {
  return (STORY_ANIMATE_KINDS as readonly string[]).includes(value);
}

/** 1-based chapter index as used in URL `ch=`. */
export function chapterFromParam(ch: number, story: Story): StoryChapter | null {
  if (!Number.isInteger(ch) || ch < 1 || ch > story.chapters.length) return null;
  return story.chapters[ch - 1] ?? null;
}
