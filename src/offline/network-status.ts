/**
 * Offline / online status detection & terrain downgrade decision (DESIGN §15.6 / M6 6.4).
 */
import { useEffect, useState } from 'react';

export const OFFLINE_TERRAIN_REASON = '离线模式 · 仅 2D 晕渲 / 同源 DEM 兜底';

export function getInitialOnlineState(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.onLine !== 'boolean') {
    return true;
  }
  return navigator.onLine;
}

export function shouldDowngradeTerrainForOffline(online: boolean): {
  downgrade: boolean;
  reason: string | null;
} {
  if (!online) {
    return { downgrade: true, reason: OFFLINE_TERRAIN_REASON };
  }
  return { downgrade: false, reason: null };
}

export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState<boolean>(() => getInitialOnlineState());

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return online;
}
