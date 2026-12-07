/**
 * TR-97 / TR-169：课程进度、收藏、笔记。
 * DESIGN §18：IndexedDB 存进度、答题记录、收藏实体、Markdown 笔记；一键导出/导入 JSON；无账号。
 * 仍接受 StorageLike 注入以兼容既有单测；默认路径以 IndexedDB 为准，并镜像 localStorage 以便同步读取。
 */
export const PROGRESS_KEY = 'chm.lessons.progress.v1';
/** 全量学习状态镜像（进度+笔记+收藏），与 IndexedDB 双写。 */
export const LEARN_STATE_KEY = 'chm.learn.state.v1';
export const LEARN_IDB_NAME = 'chm.learn.v1';
export const LEARN_IDB_STORE = 'state';
export const LEARN_IDB_KEY = 'bundle';
export const LEARN_EXPORT_VERSION = 1 as const;

export interface LessonProgress {
  /** 题目 id → 是否曾经答对（主动重练前累计）。 */
  answers: Record<string, boolean>;
  completed: boolean;
}

export type ProgressMap = Record<string, LessonProgress>;

export interface LearnStateBundle {
  version: typeof LEARN_EXPORT_VERSION;
  progress: ProgressMap;
  /** 收藏的实体 id。 */
  favorites: string[];
  /** 课 id → Markdown 笔记。 */
  notes: Record<string, string>;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

type IDBFactoryLike = Pick<IDBFactory, 'open'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function defaultIDB(): IDBFactoryLike | null {
  try {
    return typeof indexedDB === 'undefined' ? null : indexedDB;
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

function emptyBundle(): LearnStateBundle {
  return { version: LEARN_EXPORT_VERSION, progress: {}, favorites: [], notes: {} };
}

function mergeProgress(a: ProgressMap, b: ProgressMap): ProgressMap {
  const out: ProgressMap = { ...a };
  for (const [id, value] of Object.entries(b)) {
    const prev = out[id];
    if (!prev) {
      out[id] = value;
      continue;
    }
    const answers = { ...prev.answers };
    for (const [quizId, correct] of Object.entries(value.answers)) {
      if (correct) answers[quizId] = true;
      else if (answers[quizId] !== true) answers[quizId] = false;
    }
    out[id] = { answers, completed: prev.completed || value.completed };
  }
  return out;
}

function mergeBundles(primary: LearnStateBundle, secondary: LearnStateBundle): LearnStateBundle {
  return {
    version: LEARN_EXPORT_VERSION,
    progress: mergeProgress(primary.progress, secondary.progress),
    favorites: [...new Set([...primary.favorites, ...secondary.favorites])],
    notes: { ...secondary.notes, ...primary.notes },
  };
}

function readBundleFromStorage(storage: StorageLike | null): LearnStateBundle | null {
  if (!storage) return null;
  try {
    return parseBundle(JSON.parse(storage.getItem(LEARN_STATE_KEY) ?? 'null'));
  } catch {
    return null;
  }
}

function writeBundleToStorage(bundle: LearnStateBundle, storage: StorageLike | null): void {
  if (!storage) return;
  try {
    storage.setItem(LEARN_STATE_KEY, JSON.stringify(bundle));
  } catch {
    /* ignore */
  }
}

let writeQueue: Promise<void> = Promise.resolve();

function parseProgressMap(raw: unknown): ProgressMap {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const result: ProgressMap = {};
  for (const [id, value] of Object.entries(raw)) if (isProgress(value)) result[id] = value;
  return result;
}

function parseBundle(raw: unknown): LearnStateBundle | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  if (record.version !== LEARN_EXPORT_VERSION) return null;
  const favorites = Array.isArray(record.favorites)
    ? record.favorites.filter((item): item is string => typeof item === 'string')
    : [];
  const notes: Record<string, string> = {};
  if (typeof record.notes === 'object' && record.notes !== null && !Array.isArray(record.notes)) {
    for (const [id, value] of Object.entries(record.notes)) {
      if (typeof value === 'string') notes[id] = value;
    }
  }
  return {
    version: LEARN_EXPORT_VERSION,
    progress: parseProgressMap(record.progress),
    favorites,
    notes,
  };
}

/** 模块内缓存：hydrate 后与每次写入同步；供同步 read* API 使用。 */
let cache: LearnStateBundle = emptyBundle();
let hydrated = false;

function readProgressFromStorage(storage: StorageLike | null): ProgressMap {
  if (!storage) return {};
  try {
    const parsed: unknown = JSON.parse(storage.getItem(PROGRESS_KEY) ?? '{}');
    return parseProgressMap(parsed);
  } catch {
    return {};
  }
}

function writeProgressToStorage(progress: ProgressMap, storage: StorageLike | null): void {
  if (!storage) return;
  try {
    storage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    /* 存储满或被禁用时只在本次会话内生效。 */
  }
}

function openLearnDB(factory: IDBFactoryLike): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(LEARN_IDB_NAME, 1);
    request.onerror = () => reject(request.error ?? new Error('indexedDB open failed'));
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(LEARN_IDB_STORE)) db.createObjectStore(LEARN_IDB_STORE);
    };
    request.onsuccess = () => resolve(request.result);
  });
}

async function idbGet(factory: IDBFactoryLike | null): Promise<LearnStateBundle | null> {
  if (!factory) return null;
  try {
    const db = await openLearnDB(factory);
    try {
      const raw = await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction(LEARN_IDB_STORE, 'readonly');
        const req = tx.objectStore(LEARN_IDB_STORE).get(LEARN_IDB_KEY);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('indexedDB get failed'));
      });
      return parseBundle(raw);
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

async function idbSet(bundle: LearnStateBundle, factory: IDBFactoryLike | null): Promise<void> {
  if (!factory) return;
  try {
    const db = await openLearnDB(factory);
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(LEARN_IDB_STORE, 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('indexedDB put failed'));
        tx.objectStore(LEARN_IDB_STORE).put(bundle, LEARN_IDB_KEY);
      });
    } finally {
      db.close();
    }
  } catch {
    /* IndexedDB 不可用时仍保留内存 / localStorage 镜像。 */
  }
}

function persistCache(
  storage: StorageLike | null = defaultStorage(),
  factory: IDBFactoryLike | null = defaultIDB(),
): void {
  writeProgressToStorage(cache.progress, storage);
  writeBundleToStorage(cache, storage);
  const snapshot = cache;
  writeQueue = writeQueue.then(() => idbSet(snapshot, factory));
}

/** 等待已排队的 IndexedDB 写入完成（刷新前 / E2E 可 await）。 */
export function flushLearnState(): Promise<void> {
  return writeQueue;
}

/**
 * 启动时从 IndexedDB 灌入缓存；若 IDB 空则迁移 localStorage 进度。
 * App / 面板应在首屏 await 一次。
 */
export async function hydrateLearnState(
  storage: StorageLike | null = defaultStorage(),
  factory: IDBFactoryLike | null = defaultIDB(),
): Promise<LearnStateBundle> {
  await writeQueue;
  const fromIdb = await idbGet(factory);
  const fromLsBundle = readBundleFromStorage(storage);
  const fromLegacyProgress = readProgressFromStorage(storage);
  if (fromLsBundle) {
    // localStorage 镜像是同步落盘的真相源；IDB 可能仍有未完成队列中的旧快照。
    cache = fromIdb
      ? {
          version: LEARN_EXPORT_VERSION,
          progress: fromLsBundle.progress,
          favorites: [...new Set([...fromIdb.favorites, ...fromLsBundle.favorites])],
          notes: { ...fromIdb.notes, ...fromLsBundle.notes },
        }
      : fromLsBundle;
  } else if (fromIdb) {
    cache = fromIdb;
  } else {
    const migrated = emptyBundle();
    migrated.progress = fromLegacyProgress;
    cache = migrated;
  }
  if (Object.keys(fromLegacyProgress).length > 0) {
    // legacy 进度键只补 LS/IDB 都缺的课，不把已删除的课用 OR completed 救回来
    const filled = { ...cache.progress };
    for (const [id, value] of Object.entries(fromLegacyProgress)) {
      if (!filled[id]) filled[id] = value;
    }
    cache = { ...cache, progress: filled };
  }
  writeProgressToStorage(cache.progress, storage);
  writeBundleToStorage(cache, storage);
  await idbSet(cache, factory);
  hydrated = true;
  return cache;
}

export function getLearnState(): LearnStateBundle {
  return cache;
}

export function readProgress(storage?: StorageLike | null): ProgressMap {
  if (storage !== undefined) return readProgressFromStorage(storage);
  if (!hydrated) {
    const fromLs = readProgressFromStorage(defaultStorage());
    if (Object.keys(cache.progress).length === 0 && Object.keys(fromLs).length > 0) {
      cache = { ...cache, progress: fromLs };
    }
  }
  return cache.progress;
}

/** 记一次作答；全部题目都答对过即标记完成（完成后不再回退）。 */
export function recordAnswer(
  lessonId: string,
  quizIds: readonly string[],
  quizId: string,
  correct: boolean,
  storage?: StorageLike | null,
): LessonProgress {
  if (storage !== undefined) {
    const all = readProgressFromStorage(storage);
    const previous = all[lessonId] ?? { answers: {}, completed: false };
    const answers = { ...previous.answers, [quizId]: previous.answers[quizId] === true || correct };
    const completed = previous.completed || quizIds.every((id) => answers[id] === true);
    const next: LessonProgress = { answers, completed };
    all[lessonId] = next;
    writeProgressToStorage(all, storage);
    return next;
  }
  const all = { ...cache.progress };
  const previous = all[lessonId] ?? { answers: {}, completed: false };
  const answers = { ...previous.answers, [quizId]: previous.answers[quizId] === true || correct };
  const completed = previous.completed || quizIds.every((id) => answers[id] === true);
  const next: LessonProgress = { answers, completed };
  all[lessonId] = next;
  cache = { ...cache, progress: all };
  persistCache();
  return next;
}

/** 仅供用户主动「重练本课」调用；其他课程和存储键不变。 */
export function resetLessonProgress(lessonId: string, storage?: StorageLike | null): void {
  if (storage !== undefined) {
    const all = readProgressFromStorage(storage);
    delete all[lessonId];
    writeProgressToStorage(all, storage);
    return;
  }
  const all = { ...cache.progress };
  delete all[lessonId];
  const notes = { ...cache.notes };
  delete notes[lessonId];
  cache = { ...cache, progress: all, notes };
  persistCache();
}

export function readLessonNote(lessonId: string): string {
  return cache.notes[lessonId] ?? '';
}

export function writeLessonNote(lessonId: string, note: string): void {
  cache = { ...cache, notes: { ...cache.notes, [lessonId]: note } };
  persistCache();
}

export function readFavorites(): string[] {
  return [...cache.favorites];
}

export function toggleFavorite(entityId: string): string[] {
  const set = new Set(cache.favorites);
  if (set.has(entityId)) set.delete(entityId);
  else set.add(entityId);
  cache = { ...cache, favorites: [...set] };
  persistCache();
  return cache.favorites;
}

/** 导出学习状态 JSON（进度 / 收藏 / 笔记）。 */
export function exportLearnJson(): string {
  return `${JSON.stringify(cache, null, 2)}\n`;
}

/** 导入学习状态；校验 version 与结构，成功则写入 IndexedDB。 */
export function importLearnJson(text: string): LearnStateBundle {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('导入失败：不是合法 JSON');
  }
  const bundle = parseBundle(parsed);
  if (!bundle) throw new Error('导入失败：JSON 缺少 version/progress 等字段');
  cache = bundle;
  hydrated = true;
  persistCache();
  return cache;
}

/** 测试辅助：重置模块缓存（不清 IndexedDB，除非调用方自行处理）。 */
export function resetLearnCacheForTests(bundle: LearnStateBundle = emptyBundle()): void {
  cache = bundle;
  hydrated = false;
}
