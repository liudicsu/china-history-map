import { useEffect, useState } from 'react';
import { SW_UPDATE_EVENT } from './register-sw';

export interface SwUpdateNoticeProps {
  /** 仅用于单测覆盖默认刷新行为；生产环境默认调用 window.location.reload()。 */
  onReload?: () => void;
  /** 可选初始可见状态（便于单测直接验证展示与关闭）。 */
  initialVisible?: boolean;
}

/**
 * TR-207 (P1-3)：新版 Service Worker 接管页面时展示温和、可关闭的中文刷新提示。
 * 首次安装不显示，绝不自动强制 reload；用户可主动点击「刷新」或「关闭」。
 */
export function SwUpdateNotice({ onReload, initialVisible = false }: SwUpdateNoticeProps) {
  const [visible, setVisible] = useState(initialVisible);

  useEffect(() => {
    const onUpdate = () => setVisible(true);
    window.addEventListener(SW_UPDATE_EVENT, onUpdate);
    return () => window.removeEventListener(SW_UPDATE_EVENT, onUpdate);
  }, []);

  if (!visible) return null;

  const handleReload = () => {
    if (onReload) {
      onReload();
      return;
    }
    window.location.reload();
  };

  return (
    <div
      className="sw-update-notice"
      role="status"
      aria-live="polite"
      data-testid="sw-update-notice"
    >
      <span className="sw-update-notice-text">站点已更新，刷新页面以获取最新版本。</span>
      <span className="sw-update-notice-actions">
        <button
          type="button"
          className="sw-update-notice-reload"
          data-testid="sw-update-reload"
          onClick={handleReload}
        >
          刷新
        </button>
        <button
          type="button"
          className="sw-update-notice-close"
          data-testid="sw-update-dismiss"
          aria-label="关闭更新提示"
          onClick={() => setVisible(false)}
        >
          ✕
        </button>
      </span>
    </div>
  );
}
