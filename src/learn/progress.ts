/**
 * TR-97 / TR-169：课程进度、收藏、笔记。
 * DESIGN §18：IndexedDB 存进度、答题记录、收藏实体、Markdown 笔记；一键导出/导入 JSON；无账号。
 * 仍接受 StorageLike 注入以兼容既有单测。
 *
 * 持久化约定（TR-169 QC）：
 * - 每次写入同步更新 localStorage（PROGRESS_KEY + LEARN_STATE_KEY），再经 writeQueue 串行写入 IndexedDB。
 * - 若 LEARN_STATE_KEY 存在，hydrate 整包采用该镜像（进度与笔记），不从陈旧 IDB 快照救回已清除项。
 * - 仅当 LS 镜像缺失时才回退 IDB / 旧进度键。
 * - hydrate 与写入共用 writeQueue；await 队列并读盘后若 cache 已被更新，不得把陈旧快照写回 LS/IDB。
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

/** 模块内缓存：hydrate 后与每次写入同步；供同步 read* API 使用。 */
let cache: LearnStateBundle = emptyBundle();
let hydrated = false;
/** 每次用户写入递增；hydrate 用它判断读盘期间是否被更新。 */
let mutationEpoch = 0;
let writeQueue: Promise<void> = Promise.resolve();
let pendingFlushes = 0;

function setFlushDom(status: 'pending' | 'idle'): void {
  try {
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.dataset.learnFlush = status;
    }
  } catch {
    /* ignore */
  }
}

function bumpMutation(): void {
  mutationEpoch += 1;
}

async function openLearnDB(factory: IDBFactoryLike): Promise<IDBDatabase> {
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

function enqueuePersist(
  snapshot: LearnStateBundle,
  storage: StorageLike | null,
  factory: IDBFactoryLike | null,
): void {
  writeProgressToStorage(snapshot.progress, storage);
  writeBundleToStorage(snapshot, storage);
  pendingFlushes += 1;
  setFlushDom('pending');
  writeQueue = writeQueue
    .then(() => idbSet(snapshot, factory))
    .catch(() => {
      /* 单次写入失败不阻断队列 */
    })
    .finally(() => {
      pendingFlushes = Math.max(0, pendingFlushes - 1);
      if (pendingFlushes === 0) setFlushDom('idle');
    });
}

function persistCache(
  storage: StorageLike | null = defaultStorage(),
  factory: IDBFactoryLike | null = defaultIDB(),
): void {
  enqueuePersist(cache, storage, factory);
}

/** 等待已排队的 IndexedDB 写入完成（刷新前 / E2E 可 await）。 */
export function flushLearnState(): Promise<void> {
  return writeQueue;
}

export function getLearnFlushStatus(): 'pending' | 'idle' {
  return pendingFlushes > 0 ? 'pending' : 'idle';
}

/**
 * 启动时灌入缓存。LS 镜像存在则整包采用（进度+笔记），不从陈旧 IDB 救回已清除项。
 * 与写入共用 writeQueue；读盘后若 cache 已被更新则不回写陈旧快照。
 */
export async function hydrateLearnState(
  storage: StorageLike | null = defaultStorage(),
  factory: IDBFactoryLike | null = defaultIDB(),
): Promise<LearnStateBundle> {
  const epochAtStart = mutationEpoch;
  await writeQueue;
  // 队列等待期间若已有用户写入，以当前 cache 为准，勿用陈旧读盘结果覆盖。
  if (mutationEpoch !== epochAtStart) {
    hydrated = true;
    setFlushDom(pendingFlushes > 0 ? 'pending' : 'idle');
    return cache;
  }

  const epochBeforeRead = mutationEpoch;
  const fromIdb = await idbGet(factory);
  const fromLsBundle = readBundleFromStorage(storage);
  const fromLegacyProgress = readProgressFromStorage(storage);

  if (mutationEpoch !== epochBeforeRead) {
    hydrated = true;
    setFlushDom(pendingFlushes > 0 ? 'pending' : 'idle');
    return cache;
  }

  let next: LearnStateBundle;
  if (fromLsBundle) {
    // LS 镜像是同步真相源：进度与笔记整包采用，不合并 IDB 笔记/进度。
    next = {
      version: LEARN_EXPORT_VERSION,
      progress: fromLsBundle.progress,
      favorites: [...fromLsBundle.favorites],
      notes: { ...fromLsBundle.notes },
    };
  } else if (fromIdb) {
    next = fromIdb;
  } else {
    const migrated = emptyBundle();
    migrated.progress = fromLegacyProgress;
    next = migrated;
  }

  // 仅在无 LS 全量镜像时，用旧进度键补缺课（不复活 LS 已删除的课）。
  if (!fromLsBundle && Object.keys(fromLegacyProgress).length > 0) {
    const filled = { ...next.progress };
    for (const [id, value] of Object.entries(fromLegacyProgress)) {
      if (!filled[id]) filled[id] = value;
    }
    next = { ...next, progress: filled };
  }

  if (mutationEpoch !== epochBeforeRead) {
    hydrated = true;
    setFlushDom(pendingFlushes > 0 ? 'pending' : 'idle');
    return cache;
  }

  cache = next;
  hydrated = true;
  // 回写也走队列，避免与并发写入交叉；若此时又有 mutation，enqueue 的是最新 cache。
  if (mutationEpoch === epochBeforeRead) {
    enqueuePersist(cache, storage, factory);
  }
  return cache;
}

export function getLearnState(): LearnStateBundle {
  return cache;
}

export function readProgress(storage?: StorageLike | null): ProgressMap {
  if (storage !== undefined) return readProgressFromStorage(storage);
  if (!hydrated) {
    const fromBundle = readBundleFromStorage(defaultStorage());
    if (fromBundle && Object.keys(cache.progress).length === 0) {
      cache = fromBundle;
    } else {
      const fromLs = readProgressFromStorage(defaultStorage());
      if (Object.keys(cache.progress).length === 0 && Object.keys(fromLs).length > 0) {
        cache = { ...cache, progress: fromLs };
      }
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
  bumpMutation();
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

/** 仅供用户主动「重练本课」调用；清除该课进度与笔记，并持久化到 LS + IDB。 */
export function resetLessonProgress(lessonId: string, storage?: StorageLike | null): void {
  if (storage !== undefined) {
    const all = readProgressFromStorage(storage);
    delete all[lessonId];
    writeProgressToStorage(all, storage);
    return;
  }
  bumpMutation();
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
  bumpMutation();
  const notes = { ...cache.notes };
  if (note === '') delete notes[lessonId];
  else notes[lessonId] = note;
  cache = { ...cache, notes };
  persistCache();
}

export function readFavorites(): string[] {
  return [...cache.favorites];
}

export function toggleFavorite(entityId: string): string[] {
  bumpMutation();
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
  bumpMutation();
  cache = bundle;
  hydrated = true;
  persistCache();
  return cache;
}

/** 挂到 window / data-learn-flush，并在 pagehide/beforeunload 时 flush。 */
export function installLearnFlushHooks(): void {
  if (typeof window === 'undefined') return;
  const w = window as Window & { __chmFlushLearnState?: () => Promise<void> };
  w.__chmFlushLearnState = flushLearnState;
  setFlushDom(pendingFlushes > 0 ? 'pending' : 'idle');
  const onLeave = () => {
    void flushLearnState();
  };
  window.addEventListener('pagehide', onLeave);
  window.addEventListener('beforeunload', onLeave);
}

/** @internal 测试用：把 barrier 串入 writeQueue，模拟慢 hydrate。 */
export function enqueueLearnWriteBarrier(barrier: Promise<void>): void {
  writeQueue = writeQueue.then(() => barrier);
}

/** 测试辅助：重置模块缓存（不清 IndexedDB，除非调用方自行处理）。 */
export function resetLearnCacheForTests(bundle: LearnStateBundle = emptyBundle()): void {
  cache = bundle;
  hydrated = false;
  mutationEpoch = 0;
  pendingFlushes = 0;
  setFlushDom('idle');
}
