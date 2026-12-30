import { TryExamples } from '@/onboarding/TryExamples';
import type { TryExample } from '@/onboarding/examples';

export interface StoryEmptyPanelProps {
  onSelectExample: (example: TryExample) => void;
  onClose: () => void;
}

/**
 * M6 6.2 专题模式空状态（未选具体专题时展示 3 个真实 MVP 专题「试试看」深链）。
 */
export function StoryEmptyPanel({ onSelectExample, onClose }: StoryEmptyPanelProps) {
  return (
    <aside className="story-empty-panel" data-testid="story-empty-panel" aria-label="专题空状态">
      <header className="story-empty-panel__head">
        <h2>跟专题</h2>
        <button
          type="button"
          className="story-empty-panel__close"
          data-testid="story-empty-close"
          onClick={onClose}
        >
          关闭
        </button>
      </header>
      <p className="story-empty-panel__hint">尚未选择专题。可从下方任选一个 MVP 专题开始导览：</p>
      <TryExamples mode="story" onSelectExample={onSelectExample} heading="试试看 · 精选专题" />
    </aside>
  );
}
