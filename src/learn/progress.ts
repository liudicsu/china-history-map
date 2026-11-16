/**
 * TR-97：课程进度只存本地 localStorage（负责人裁定，无后端、无账号）。
 * DESIGN §18 原定 IndexedDB（含笔记、收藏、导出导入），留待后续批次；本批只记每题是否答对与课程是否完成。
 */
export const PROGRESS_KEY = 'chm.lessons.progress.v1';

export interface LessonProgress {
  /** 题目 id → 是否曾经答对（主动重练前累计）。 */
  answers: Record<string, boolean>;
  completed: boolean;
}

export type ProgressMap = Record<string, LessonProgress>;

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function isProgress(value: unknown): value is LessonProgress {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  if (typeof record.completed !== 'boolean') return false;
  if (typeof record.answers !== 'object' || record.answers === null) return false;
  return Object.values(record.answers).every((answer) => typeof answer === 'boolean');
}

export function readProgress(storage: StorageLike | null = defaultStorage()): ProgressMap {
  if (!storage) return {};
  try {
    const parsed: unknown = JSON.parse(storage.getItem(PROGRESS_KEY) ?? '{}');
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const result: ProgressMap = {};
    for (const [id, value] of Object.entries(parsed)) if (isProgress(value)) result[id] = value;
    return result;
  } catch {
    return {};
  }
}

/** 记一次作答；全部题目都答对过即标记完成（完成后不再回退）。 */
export function recordAnswer(
  lessonId: string,
  quizIds: readonly string[],
  quizId: string,
  correct: boolean,
  storage: StorageLike | null = defaultStorage(),
): LessonProgress {
  const all = readProgress(storage);
  const previous = all[lessonId] ?? { answers: {}, completed: false };
  const answers = { ...previous.answers, [quizId]: previous.answers[quizId] === true || correct };
  const completed = previous.completed || quizIds.every((id) => answers[id] === true);
  const next: LessonProgress = { answers, completed };
  all[lessonId] = next;
  if (storage) {
    try {
      storage.setItem(PROGRESS_KEY, JSON.stringify(all));
    } catch {
      // 存储满或被禁用时只在本次会话内生效。
    }
  }
  return next;
}

/** 仅供用户主动「重练本课」调用；其他课程和存储键不变。 */
export function resetLessonProgress(
  lessonId: string,
  storage: StorageLike | null = defaultStorage(),
): void {
  const all = readProgress(storage);
  delete all[lessonId];
  if (storage) {
    try {
      storage.setItem(PROGRESS_KEY, JSON.stringify(all));
    } catch {
      /* 与作答保存一致：存储不可写时不让界面崩溃。 */
    }
  }
}
