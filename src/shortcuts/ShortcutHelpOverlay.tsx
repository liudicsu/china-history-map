import { useEffect, useRef } from 'react';
import { SHORTCUT_HELP_GROUPS } from './model';
import './shortcuts.css';

type Props = {
  open: boolean;
  onClose: () => void;
};

/**
 * M6 6.3 快捷键帮助浮层（? 键或顶栏 ? 按钮开关，Esc / 遮罩 / 关闭按钮退出）。
 */
export function ShortcutHelpOverlay({ open, onClose }: Props) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => closeBtnRef.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="shortcut-help-backdrop"
      data-testid="shortcut-help-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="shortcut-help-dialog"
        data-testid="shortcut-help-overlay"
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcut-help-title"
      >
        <header className="shortcut-help-header">
          <h2 id="shortcut-help-title">快捷键指南</h2>
          <button
            ref={closeBtnRef}
            type="button"
            className="shortcut-help-close"
            data-testid="shortcut-help-close"
            aria-label="关闭快捷键帮助"
            onClick={onClose}
          >
            关闭
          </button>
        </header>
        <p className="shortcut-help-note">
          输入框内自动屏蔽单键快捷键，Ctrl/Cmd+K 与 Esc 随时可用。
        </p>
        <div className="shortcut-help-groups">
          {SHORTCUT_HELP_GROUPS.map((group) => (
            <section
              key={group.id}
              className="shortcut-help-group"
              data-testid={`shortcut-help-group-${group.id}`}
            >
              <h3>{group.title}</h3>
              <ul>
                {group.items.map((item) => (
                  <li key={item.keys.join('+')}>
                    <span className="shortcut-help-keys">
                      {item.keys.map((k) => (
                        <kbd key={k}>{k}</kbd>
                      ))}
                    </span>
                    <span className="shortcut-help-desc">{item.description}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
