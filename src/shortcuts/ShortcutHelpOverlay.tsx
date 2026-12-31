import { useRef } from 'react';
import { useDialogFocus } from '@/a11y/useDialogFocus';
import { SHORTCUT_HELP_GROUPS } from './help-groups';
import './shortcuts.css';

type Props = {
  open: boolean;
  onClose: () => void;
};

/**
 * M6 6.3 / 6.5 快捷键帮助浮层（? 键或顶栏 ? 按钮开关，Esc / 遮罩 / 关闭按钮退出）。
 * 打开时圈定焦点（Tab/Shift+Tab 在浮层内循环），关闭时把焦点还回触发元素。
 */
export function ShortcutHelpOverlay({ open, onClose }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useDialogFocus({
    open,
    containerRef: dialogRef,
    initialFocusRef: closeBtnRef,
    onEscape: onClose,
  });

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
