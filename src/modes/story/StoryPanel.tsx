import { useEffect, useMemo, useRef } from 'react';
import { AiBadge } from '@/app/AiBadge';
import { DoubtBadge } from '@/app/DoubtBadge';
import {
  findDoubtForEntity,
  findDoubtForStoryChapter,
  findDoubtsForStory,
  useReviewDoubt,
  type ReviewDoubtItem,
} from '@/data/review-doubt';
import { useMapCommands } from '@/store/map-commands';
import type { Story, StoryChapter } from '../../../schema/story';
import { planChapterChoreography, planForReducedMotion } from './choreography';
import { pickScrollyChapter, shouldApplyScrollyChapter } from './scrolly';
import { useStorySession } from './store';
import './story.css';

export interface StoryPanelProps {
  story: Story;
  stories?: readonly Story[];
  onSelectStory?: (storyId: string) => void;
  onClose?: () => void;
  doubtMap?: ReadonlyMap<string, ReviewDoubtItem>;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function ChapterCard({
  chapter,
  index1,
  active,
  doubtItem,
  doubtMap,
  sharedDoubtIds,
  cardRef,
}: {
  chapter: StoryChapter;
  index1: number;
  active: boolean;
  doubtItem: ReviewDoubtItem | null;
  doubtMap: ReadonlyMap<string, ReviewDoubtItem>;
  sharedDoubtIds: ReadonlySet<string>;
  cardRef: (el: HTMLElement | null) => void;
}) {
  const plan = useMemo(() => {
    const base = planChapterChoreography(chapter);
    return prefersReducedMotion() ? planForReducedMotion(base) : base;
  }, [chapter]);
  const shownDoubts = useMemo(() => {
    const seen = new Set<string>(sharedDoubtIds);
    if (doubtItem) seen.add(doubtItem.entityId);
    const list: ReviewDoubtItem[] = [];
    for (const id of plan.show) {
      const hit = findDoubtForEntity(doubtMap, id);
      if (hit && !seen.has(hit.entityId)) {
        seen.add(hit.entityId);
        list.push(hit);
      }
    }
    return list;
  }, [plan.show, doubtItem, doubtMap, sharedDoubtIds]);

  return (
    <article
      ref={cardRef}
      className={`story-chapter${active ? ' story-chapter-active' : ''}`}
      data-chapter-id={chapter.id}
      data-chapter-index={index1}
      data-show={plan.show.join(',')}
      aria-current={active ? 'step' : undefined}
    >
      <h3>
        {chapter.t} · {chapter.title}
      </h3>
      {doubtItem ? <DoubtBadge item={doubtItem} compact /> : null}
      {shownDoubts.map((item) => (
        <DoubtBadge key={item.entityId} item={item} compact />
      ))}
      <p className="story-text">{chapter.text}</p>
      {chapter.quote ? (
        <blockquote cite={chapter.quote.source}>
          「{chapter.quote.text}」
          {chapter.quote.source ? <footer>— {chapter.quote.source}</footer> : null}
        </blockquote>
      ) : null}
      {plan.numbers.length > 0 ? (
        <ul className="story-numbers">
          {plan.numbers.map((row) => (
            <li key={`${row.label}-${row.value}`}>
              {row.label}：{row.value}
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}

export function StoryPanel({ story, stories, onSelectStory, onClose, doubtMap }: StoryPanelProps) {
  const resolvedDoubtMap = useReviewDoubt(doubtMap);
  const storyDoubt = findDoubtForEntity(resolvedDoubtMap, `story:${story.id}`);
  const storyDoubtItems = useMemo(
    () => findDoubtsForStory(resolvedDoubtMap, story.id),
    [resolvedDoubtMap, story.id],
  );
  const { sharedShownDoubts, sharedDoubtIds } = useMemo(() => {
    const counts = new Map<string, number>();
    const itemsById = new Map<string, ReviewDoubtItem>();
    for (const ch of story.chapters) {
      const chShow = planChapterChoreography(ch).show;
      const chapterSeen = new Set<string>();
      for (const id of chShow) {
        const hit = findDoubtForEntity(resolvedDoubtMap, id);
        if (!hit || chapterSeen.has(hit.entityId)) continue;
        chapterSeen.add(hit.entityId);
        counts.set(hit.entityId, (counts.get(hit.entityId) ?? 0) + 1);
        itemsById.set(hit.entityId, hit);
      }
    }
    const shared: ReviewDoubtItem[] = [];
    const ids = new Set<string>();
    if (storyDoubt) ids.add(storyDoubt.entityId);
    for (const [entityId, count] of counts.entries()) {
      if (count > 1 && !ids.has(entityId)) {
        const item = itemsById.get(entityId);
        if (item) {
          shared.push(item);
          ids.add(entityId);
        }
      }
    }
    return { sharedShownDoubts: shared, sharedDoubtIds: ids };
  }, [story.chapters, resolvedDoubtMap, storyDoubt]);
  const chapter = useStorySession((s) => s.chapter);
  const playing = useStorySession((s) => s.playing);
  const exploring = useStorySession((s) => s.exploring);
  const setChapter = useStorySession((s) => s.setChapter);
  const setPlaying = useStorySession((s) => s.setPlaying);
  const freeExplore = useStorySession((s) => s.freeExplore);
  const returnToNarrative = useStorySession((s) => s.returnToNarrative);
  const go = useMapCommands((s) => s.go);
  const setStoryHighlight = useMapCommands((s) => s.setStoryHighlight);

  const total = story.chapters.length;
  const safeChapter = Math.min(Math.max(1, chapter), total);
  const current = story.chapters[safeChapter - 1]!;
  const plan = useMemo(() => {
    const base = planChapterChoreography(current);
    return prefersReducedMotion() ? planForReducedMotion(base) : base;
  }, [current]);

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Map<number, HTMLElement>>(new Map());
  /** Skip one IntersectionObserver cycle after button/play scrollIntoView. */
  const ignoreScrollyRef = useRef(false);
  const exploringRef = useRef(exploring);
  const chapterRef = useRef(safeChapter);

  useEffect(() => {
    exploringRef.current = exploring;
  }, [exploring]);

  useEffect(() => {
    chapterRef.current = safeChapter;
  }, [safeChapter]);

  const setCardRef = (index1: number, el: HTMLElement | null) => {
    if (el) cardRefs.current.set(index1, el);
    else cardRefs.current.delete(index1);
  };

  const goToChapter = (index1: number) => {
    ignoreScrollyRef.current = true;
    setChapter(index1);
    const node = cardRefs.current.get(index1);
    node?.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'nearest',
    });
    window.setTimeout(() => {
      ignoreScrollyRef.current = false;
    }, 400);
  };

  useEffect(() => {
    if (exploring) return;
    go({
      year: plan.t,
      camera: { center: plan.camera.center, zoom: plan.camera.zoom },
    });
  }, [exploring, go, plan]);

  const showKey = plan.show.join('|');
  const dimKey = plan.dim.join('|');
  useEffect(() => {
    if (exploring) {
      setStoryHighlight(null);
      return;
    }
    setStoryHighlight({
      show: showKey ? showKey.split('|') : [],
      dim: dimKey ? dimKey.split('|') : [],
    });
    return () => setStoryHighlight(null);
  }, [exploring, showKey, dimKey, setStoryHighlight]);

  useEffect(() => {
    if (!playing || exploring) return;
    if (safeChapter >= total) {
      setPlaying(false);
      return;
    }
    const ms = Math.max(800, plan.camera.durationMs || 2500);
    const timer = window.setTimeout(() => {
      goToChapter(safeChapter + 1);
    }, ms);
    return () => window.clearTimeout(timer);
    // goToChapter closes over setChapter; intentional on chapter tick only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, exploring, safeChapter, total, plan.camera.durationMs, setPlaying]);

  // Scrollytelling: stack of chapter cards; intersecting card updates session chapter.
  useEffect(() => {
    const root = scrollerRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;

    const ratios = new Map<number, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const raw = (entry.target as HTMLElement).dataset.chapterIndex;
          const index1 = raw ? Number(raw) : NaN;
          if (!Number.isInteger(index1)) continue;
          ratios.set(index1, entry.intersectionRatio);
        }
        if (ignoreScrollyRef.current) return;
        const visible = [...ratios.entries()].map(([ch, ratio]) => ({ chapter: ch, ratio }));
        const next = pickScrollyChapter(visible);
        if (shouldApplyScrollyChapter(exploringRef.current, next, chapterRef.current)) {
          setChapter(next);
        }
      },
      { root, threshold: [0, 0.25, 0.45, 0.6, 0.75, 1] },
    );

    for (const node of cardRefs.current.values()) observer.observe(node);
    return () => observer.disconnect();
  }, [story.id, total, setChapter]);

  // Keep the active card in view when chapter changes from URL / return-to-narrative.
  useEffect(() => {
    if (exploring) return;
    const node = cardRefs.current.get(safeChapter);
    if (!node || !scrollerRef.current) return;
    const root = scrollerRef.current;
    const rootRect = root.getBoundingClientRect();
    const cardRect = node.getBoundingClientRect();
    const fullyVisible = cardRect.top >= rootRect.top && cardRect.bottom <= rootRect.bottom;
    if (fullyVisible) return;
    ignoreScrollyRef.current = true;
    node.scrollIntoView({ behavior: 'auto', block: 'nearest' });
    window.setTimeout(() => {
      ignoreScrollyRef.current = false;
    }, 100);
  }, [safeChapter, exploring]);

  return (
    <aside className="story-panel" data-testid="story-panel" aria-label={`专题 ${story.title}`}>
      {stories && stories.length > 1 && onSelectStory ? (
        <nav className="story-switcher" data-testid="story-switcher" aria-label="切换专题">
          {stories.map((item) => {
            const active = item.id === story.id;
            return (
              <button
                key={item.id}
                type="button"
                className={active ? 'is-active' : undefined}
                data-testid={`story-switch-${item.id}`}
                aria-current={active ? 'true' : undefined}
                onClick={() => {
                  if (!active) onSelectStory(item.id);
                }}
              >
                {item.title}
              </button>
            );
          })}
        </nav>
      ) : null}
      <div className="story-meta">
        <h2>{story.title}</h2>
        <span>
          {safeChapter}/{total}
        </span>
      </div>
      <AiBadge />
      {storyDoubt ? (
        <DoubtBadge item={storyDoubt} compact />
      ) : storyDoubtItems.length > 0 ? (
        <div
          className="review-doubt-notice is-compact"
          role="note"
          data-testid="story-doubt-summary"
          data-review-status="doubt"
        >
          <span className="review-doubt-pill">待复核 / 存疑</span>
          <span className="review-doubt-text">
            本专题含 {storyDoubtItems.length} 章待复核内容（详见章节标注）。
          </span>
        </div>
      ) : null}
      {sharedShownDoubts.length > 0 ? (
        <div className="story-shared-doubts" data-testid="story-shared-doubts">
          {sharedShownDoubts.map((item) => (
            <DoubtBadge key={item.entityId} item={item} compact />
          ))}
        </div>
      ) : null}
      {exploring ? (
        <div className="story-explore-banner" role="status">
          自由探索中：地图已解锁。滚动不会抢回镜头；点「回到叙事」恢复本章编排。
        </div>
      ) : null}
      <div className="story-scroller" ref={scrollerRef} data-testid="story-scroller">
        {story.chapters.map((ch, i) => {
          const index1 = i + 1;
          return (
            <ChapterCard
              key={ch.id}
              chapter={ch}
              index1={index1}
              active={index1 === safeChapter}
              doubtItem={findDoubtForStoryChapter(resolvedDoubtMap, story.id, ch.id)}
              doubtMap={resolvedDoubtMap}
              sharedDoubtIds={sharedDoubtIds}
              cardRef={(el) => setCardRef(index1, el)}
            />
          );
        })}
      </div>
      <div className="story-actions">
        <button
          type="button"
          disabled={safeChapter <= 1}
          onClick={() => goToChapter(safeChapter - 1)}
        >
          ◀ 上一章
        </button>
        <button
          type="button"
          disabled={safeChapter >= total}
          onClick={() => goToChapter(safeChapter + 1)}
        >
          下一章 ▶
        </button>
        <button type="button" onClick={() => setPlaying(!playing)} disabled={exploring}>
          {playing ? '暂停' : '播放'}
        </button>
        {exploring ? (
          <button type="button" onClick={() => returnToNarrative()}>
            回到叙事
          </button>
        ) : (
          <button type="button" onClick={() => freeExplore()}>
            自由探索
          </button>
        )}
        {onClose ? (
          <button type="button" onClick={onClose}>
            关闭
          </button>
        ) : null}
      </div>
    </aside>
  );
}
