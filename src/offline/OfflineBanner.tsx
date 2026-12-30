import { useOnlineStatus } from './network-status';
import './offline.css';

export function OfflineBanner() {
  const online = useOnlineStatus();
  if (online) return null;

  return (
    <div role="status" aria-live="polite" className="offline-banner" data-testid="offline-banner">
      离线模式：已切换本地缓存（应用壳、年号表与已访问瓦片可用，地形自动降级为 2D 晕渲 / 同源 DEM）
    </div>
  );
}
