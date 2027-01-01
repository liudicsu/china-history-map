import { useEffect, useRef, useState } from 'react';
import type { Lesson } from '../../schema/lesson';
import { sortLessonsByYear } from './order';
import { hydrateLearnState, readProgress, type ProgressMap } from './progress';

/** 页头「课程」入口：按年份列出全部课程（TR-98），点一课即打开；已完成的课按本地进度分课标记。 */
export function LessonMenu({
  lessons,
  activeId,
  onOpen,
  loading = false,
  error = null,
}: {
  lessons: Lesson[];
  activeId: string | null;
  onOpen: (id: string) => void;
  loading?: boolean;
  error?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [progress, setProgress] = useState<ProgressMap>({});
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void hydrateLearnState().then(() => {
      if (!cancelled) setProgress(readProgress());
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229 || event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setOpen(false);
      triggerRef.current?.focus();
    };
    const onPointerDown = (event: MouseEvent | PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Element &&
        typeof target.closest === 'function' &&
        target.closest('[data-testid="lesson-load-error"]')
      ) {
        return;
      }
      if (
        containerRef.current &&
        target instanceof Node &&
        !containerRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  return (
    <div className="lesson-menu" ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        className="lesson-menu-button"
        data-testid="lesson-menu-button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        课程
      </button>
      {open ? (
        <ul className="lesson-menu-list" data-testid="lesson-menu-list">
          {lessons.length === 0 ? (
            <li>
              {loading
                ? '课程加载中…'
                : error
                  ? '课程加载失败，请使用提示中的重试按钮'
                  : '暂无课程'}
            </li>
          ) : null}
          {sortLessonsByYear(lessons).map((lesson) => (
            <li key={lesson.id}>
              <button
                type="button"
                data-testid={`lesson-open-${lesson.id}`}
                aria-current={lesson.id === activeId}
                onClick={() => {
                  setOpen(false);
                  onOpen(lesson.id);
                }}
              >
                {lesson.title}
                {progress[lesson.id]?.completed ? (
                  <span data-testid={`lesson-done-${lesson.id}`}>（已完成）</span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
