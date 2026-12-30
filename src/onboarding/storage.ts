/**
 * M6 6.2 Onboarding persistence helpers.
 * All localStorage reads/writes are wrapped in try/catch so privacy modes,
 * SecurityError, QuotaExceededError, or missing storage never throw.
 */

export const ONBOARDING_STORAGE_KEY = 'chm.onboarding.v1.status';

export type OnboardingStorageStatus = 'completed' | 'skipped' | null;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

export function readOnboardingStatus(storage?: StorageLike | null): OnboardingStorageStatus {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return null;
  try {
    const raw = target.getItem(ONBOARDING_STORAGE_KEY);
    if (raw === 'completed' || raw === 'skipped') return raw;
    return null;
  } catch {
    return null;
  }
}

export function writeOnboardingStatus(
  status: 'completed' | 'skipped',
  storage?: StorageLike | null,
): boolean {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return false;
  try {
    target.setItem(ONBOARDING_STORAGE_KEY, status);
    return true;
  } catch {
    return false;
  }
}

export function clearOnboardingStatus(storage?: StorageLike | null): boolean {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return false;
  try {
    target.removeItem(ONBOARDING_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
