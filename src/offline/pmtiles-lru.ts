/**
 * Pure LRU eviction engine for PMTiles range cache (DESIGN §15.6 / M6 6.4).
 * Strict upper bound: 200 MB (209,715,200 bytes).
 */

export const PMTILES_LRU_MAX_BYTES = 200 * 1024 * 1024;

export type LruEntry = {
  key: string;
  bytes: number;
  lastAccessed: number;
};

export type LruState = {
  entries: LruEntry[];
  totalBytes: number;
};

export type LruPutResult = {
  state: LruState;
  accepted: boolean;
  evictedKeys: string[];
};

export function createLruState(initialEntries: readonly LruEntry[] = []): LruState {
  const byKey = new Map<string, LruEntry>();
  for (const item of initialEntries) {
    if (!item || typeof item.key !== 'string' || item.key.length === 0) continue;
    if (!Number.isFinite(item.bytes) || item.bytes < 0) continue;
    const lastAccessed = Number.isFinite(item.lastAccessed) ? item.lastAccessed : 0;
    const prev = byKey.get(item.key);
    if (!prev || lastAccessed >= prev.lastAccessed) {
      byKey.set(item.key, {
        key: item.key,
        bytes: Math.floor(item.bytes),
        lastAccessed,
      });
    }
  }
  const entries = Array.from(byKey.values());
  const totalBytes = entries.reduce((sum, entry) => sum + entry.bytes, 0);
  return { entries, totalBytes };
}

export function touchLruEntry(state: LruState, key: string, now: number): LruState {
  const ts = Number.isFinite(now) ? now : 0;
  let changed = false;
  const entries = state.entries.map((entry) => {
    if (entry.key !== key) return entry;
    changed = true;
    return { ...entry, lastAccessed: ts };
  });
  return changed ? { entries, totalBytes: state.totalBytes } : state;
}

export function deleteLruEntry(state: LruState, key: string): LruState {
  const entries = state.entries.filter((entry) => entry.key !== key);
  if (entries.length === state.entries.length) return state;
  const totalBytes = entries.reduce((sum, entry) => sum + entry.bytes, 0);
  return { entries, totalBytes };
}

export function putLruEntry(
  state: LruState,
  key: string,
  bytes: number,
  now: number,
  maxBytes: number = PMTILES_LRU_MAX_BYTES,
): LruPutResult {
  if (!key || !Number.isFinite(bytes) || bytes < 0 || !Number.isFinite(maxBytes) || maxBytes <= 0) {
    return { state, accepted: false, evictedKeys: [] };
  }
  const size = Math.floor(bytes);
  // Single entry larger than capacity limit: reject safely without evicting existing entries.
  if (size > maxBytes) {
    return { state, accepted: false, evictedKeys: [] };
  }

  const ts = Number.isFinite(now) ? now : 0;
  const remaining = state.entries.filter((entry) => entry.key !== key);
  let totalBytes = remaining.reduce((sum, entry) => sum + entry.bytes, 0) + size;
  const evictedKeys: string[] = [];

  if (totalBytes > maxBytes) {
    // Sort candidates by oldest lastAccessed first; deterministic tie-break by key.
    const sorted = [...remaining].sort((a, b) =>
      a.lastAccessed !== b.lastAccessed
        ? a.lastAccessed - b.lastAccessed
        : a.key.localeCompare(b.key),
    );
    const evictedSet = new Set<string>();
    for (const candidate of sorted) {
      if (totalBytes <= maxBytes) break;
      evictedSet.add(candidate.key);
      evictedKeys.push(candidate.key);
      totalBytes -= candidate.bytes;
    }
    const kept = remaining.filter((entry) => !evictedSet.has(entry.key));
    kept.push({ key, bytes: size, lastAccessed: ts });
    return {
      state: { entries: kept, totalBytes },
      accepted: true,
      evictedKeys,
    };
  }

  remaining.push({ key, bytes: size, lastAccessed: ts });
  return {
    state: { entries: remaining, totalBytes },
    accepted: true,
    evictedKeys,
  };
}
