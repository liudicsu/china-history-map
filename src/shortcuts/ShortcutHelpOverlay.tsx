import { useEffect, useRef } from 'react';
import { SHORTCUT_HELP_GROUPS } from './model';
import './shortcuts.css';

type Props = {
  open: boolean;
  onClose: () => void;
};

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * M6 6.3 / 6.5 快捷键帮助浮层（? 键或顶栏 ? 按钮开关，Esc / 遮罩 / 关闭按钮退出）。
 * 打开时圈定焦点（Tab/Shift+Tab 在浮层内循环），关闭时把焦点还回触发元素。
 */
export function ShortcutHelpOverlay({ open, onClose }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusTimer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 0);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusables = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      if (focusables.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !dialog.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !dialog.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown, true);
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected) {
        window.setTimeout(() => prev.focus(), 0);
      }
    };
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
        ref={dialogRef}
        tabIndex={-1}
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
          输入框内自动屏蔽单键快捷键，Ctrl/Cmd+K 与 Esc 随时可用。帮助浮层打开期间仅响应 Esc 与 ?。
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
export default ShortcutHelpOverlay;
