import { useEffect, useMemo, useState } from 'react';
import { AiNotice } from '@/app/AiNotice';
import { LessonMenu } from '@/learn/LessonMenu';
import { LessonPanel } from '@/learn/LessonPanel';
import { loadLessons } from '@/learn/load';
import { MapView } from '@/map/MapView';
import {
  parseEntityParam,
  parseLessonParam,
  replaceEntityInLocation,
  replaceLessonInLocation,
} from '@/map/url';
import { EntityPanel } from '@/panels/EntityPanel';
import { loadLookupStore } from '@/panels/load-lookup-store';
import { useEntityPanel } from '@/store/entity-panel';
import { useMapCommands } from '@/store/map-commands';
import type { LookupStore } from '@/workers/lookup-types';
import type { Lesson } from '../../schema/lesson';
import '@/learn/learn.css';

export default function App() {
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loadingLessons, setLoadingLessons] = useState(true);
  const [lessonError, setLessonError] = useState<string | null>(null);
  const [lessonRequest, setLessonRequest] = useState(0);
  /** false 后以用户开关课为准；popstate 时再回到跟随 URL。 */
  const [followLessonUrl, setFollowLessonUrl] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [urlEpoch, setUrlEpoch] = useState(0);
  const [lookupStore, setLookupStore] = useState<LookupStore | null>(null);
  const entityId = useEntityPanel((s) => s.entityId);
  const entityOpen = useEntityPanel((s) => s.open);
  const openEntity = useEntityPanel((s) => s.openEntity);
  const closeEntity = useEntityPanel((s) => s.close);
  const mapYear = useMapCommands((s) => s.year);
  const baseHref = useMemo(
    () => new URL(import.meta.env.BASE_URL, window.location.origin).href,
    [],
  );
  const knownLessonIds = useMemo(() => new Set(lessons.map((lesson) => lesson.id)), [lessons]);
  const urlLessonId = useMemo(() => {
    void urlEpoch;
    return parseLessonParam(window.location.search, knownLessonIds);
  }, [knownLessonIds, urlEpoch]);
  const urlEntityId = useMemo(() => {
    void urlEpoch;
    return parseEntityParam(window.location.search);
  }, [urlEpoch]);
  const resolvedActiveId = followLessonUrl ? urlLessonId : activeId;
  const year = mapYear ?? 1111;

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

  useEffect(() => {
    let cancelled = false;
    void loadLookupStore(baseHref).then((store) => {
      if (!cancelled) setLookupStore(store);
    });
    return () => {
      cancelled = true;
    };
  }, [baseHref]);

  useEffect(() => {
    const onPop = () => {
      setFollowLessonUrl(true);
      setUrlEpoch((value) => value + 1);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    if (urlEntityId) openEntity(urlEntityId);
  }, [urlEntityId, openEntity]);

  const openLesson = (id: string) => {
    setFollowLessonUrl(false);
    setActiveId(id);
    replaceLessonInLocation(id);
  };

  const closeLesson = () => {
    setFollowLessonUrl(false);
    setActiveId(null);
    replaceLessonInLocation(null);
  };

  const handleCloseEntity = () => {
    closeEntity();
    replaceEntityInLocation(null);
  };

  const handleOpenEntity = (id: string) => {
    openEntity(id);
    replaceEntityInLocation(id);
  };

  const active = lessons.find((lesson) => lesson.id === resolvedActiveId) ?? null;

  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>舆图千年</h1>
        <LessonMenu
          lessons={lessons}
          activeId={resolvedActiveId}
          onOpen={openLesson}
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
        {active ? <LessonPanel key={active.id} lesson={active} onClose={closeLesson} /> : null}
        {entityOpen && entityId && lookupStore ? (
          <EntityPanel
            entityId={entityId}
            year={year}
            store={lookupStore}
            onClose={handleCloseEntity}
            onYearChange={(y) => useMapCommands.getState().go({ year: y })}
            onOpenEntity={handleOpenEntity}
          />
        ) : null}
      </main>
      <AiNotice />
    </div>
  );
}
