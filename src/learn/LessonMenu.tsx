import { useState } from 'react';
import type { Lesson } from '../../schema/lesson';
import { readProgress } from './progress';

/** 页头「课程」入口：列出全部课程，点一课即打开。 */
export function LessonMenu({
  lessons,
  activeId,
  onOpen,
}: {
  lessons: Lesson[];
  activeId: string | null;
  onOpen: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const progress = open ? readProgress() : {};
  return (
    <div className="lesson-menu">
      <button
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
          {lessons.length === 0 ? <li>暂无课程</li> : null}
          {lessons.map((lesson) => (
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
                {progress[lesson.id]?.completed ? '（已完成）' : ''}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
