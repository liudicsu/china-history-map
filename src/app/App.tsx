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
  const [activeId, setActiveId] = useState<string | null>(null);
  const baseHref = useMemo(
    () => new URL(import.meta.env.BASE_URL, window.location.origin).href,
    [],
  );

  useEffect(() => {
    let cancelled = false;
    void loadLessons(baseHref).then((loaded) => {
      if (!cancelled) setLessons(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [baseHref]);

  const active = lessons.find((lesson) => lesson.id === activeId) ?? null;

  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>舆图千年</h1>
        <LessonMenu lessons={lessons} activeId={activeId} onOpen={setActiveId} />
      </header>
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
