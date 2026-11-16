import { useEffect, useMemo, useState } from 'react';
import { AiNotice } from '@/app/AiNotice';
import { LessonMenu } from '@/learn/LessonMenu';
import { LessonPanel } from '@/learn/LessonPanel';
import { loadLessons } from '@/learn/load';
import { MapView } from '@/map/MapView';
import type { Lesson } from '../../schema/lesson';
import '@/learn/learn.css';

export default function App() {
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loadingLessons, setLoadingLessons] = useState(true);
  const [lessonError, setLessonError] = useState<string | null>(null);
  const [lessonRequest, setLessonRequest] = useState(0);
  const [activeId, setActiveId] = useState<string | null>(null);
  const baseHref = useMemo(
    () => new URL(import.meta.env.BASE_URL, window.location.origin).href,
    [],
  );

  useEffect(() => {
    let cancelled = false;
    void loadLessons(baseHref)
      .then((loaded) => {
        if (!cancelled) setLessons(loaded);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLessons([]);
          setLessonError(error instanceof Error ? error.message : '课程加载失败，请重试。');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingLessons(false);
      });
    return () => {
      cancelled = true;
    };
  }, [baseHref, lessonRequest]);

  const active = lessons.find((lesson) => lesson.id === activeId) ?? null;

  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>舆图千年</h1>
        <LessonMenu
          lessons={lessons}
          activeId={activeId}
          onOpen={setActiveId}
          loading={loadingLessons}
          error={lessonError}
        />
      </header>
      {lessonError ? (
        <div role="alert" className="lesson-load-error" data-testid="lesson-load-error">
          <p>{lessonError}</p>
          <button
            type="button"
            data-testid="lesson-load-retry"
            onClick={() => {
              setLoadingLessons(true);
              setLessonError(null);
              setLessons([]);
              setLessonRequest((value) => value + 1);
            }}
          >
            重试加载课程
          </button>
        </div>
      ) : null}
      <main className="app-main">
        <MapView />
        {active ? (
          <LessonPanel key={active.id} lesson={active} onClose={() => setActiveId(null)} />
        ) : null}
      </main>
      <AiNotice />
    </div>
  );
}
