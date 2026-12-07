import { useEffect, useMemo } from 'react';
import { AiBadge } from '@/app/AiBadge';
import { useMapCommands } from '@/store/map-commands';
import type { Story } from '../../../schema/story';
import { planChapterChoreography, planForReducedMotion } from './choreography';
import { useStorySession } from './store';
import './story.css';

export interface StoryPanelProps {
  story: Story;
  onClose?: () => void;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function StoryPanel({ story, onClose }: StoryPanelProps) {
  const chapter = useStorySession((s) => s.chapter);
  const playing = useStorySession((s) => s.playing);
  const exploring = useStorySession((s) => s.exploring);
  const setChapter = useStorySession((s) => s.setChapter);
  const setPlaying = useStorySession((s) => s.setPlaying);
  const freeExplore = useStorySession((s) => s.freeExplore);
  const returnToNarrative = useStorySession((s) => s.returnToNarrative);
  const go = useMapCommands((s) => s.go);

  const total = story.chapters.length;
  const safeChapter = Math.min(Math.max(1, chapter), total);
  const current = story.chapters[safeChapter - 1]!;
  const plan = useMemo(() => {
    const base = planChapterChoreography(current);
    return prefersReducedMotion() ? planForReducedMotion(base) : base;
  }, [current]);

  useEffect(() => {
    if (exploring) return;
    go({
      year: plan.t,
      camera: { center: plan.camera.center, zoom: plan.camera.zoom },
    });
  }, [exploring, go, plan]);

  useEffect(() => {
    if (!playing || exploring) return;
    if (safeChapter >= total) {
      setPlaying(false);
      return;
    }
    const ms = Math.max(800, plan.camera.durationMs || 2500);
    const timer = window.setTimeout(() => {
      setChapter(safeChapter + 1);
    }, ms);
    return () => window.clearTimeout(timer);
  }, [playing, exploring, safeChapter, total, plan.camera.durationMs, setChapter, setPlaying]);

  return (
    <aside className="story-panel" aria-label={`专题 ${story.title}`}>
      <div className="story-meta">
        <h2>{story.title}</h2>
        <span>
          {safeChapter}/{total}
        </span>
      </div>
      <AiBadge />
      {exploring ? (
        <div className="story-explore-banner" role="status">
          自由探索中：地图已解锁。点「回到叙事」恢复本章镜头与编排。
        </div>
      ) : null}
      <article
        className="story-chapter"
        data-chapter-id={current.id}
        data-show={plan.show.join(',')}
      >
        <h3>
          {current.t} · {current.title}
        </h3>
        <p className="story-text">{current.text}</p>
        {current.quote ? (
          <blockquote cite={current.quote.source}>
            「{current.quote.text}」
            {current.quote.source ? <footer>— {current.quote.source}</footer> : null}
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
        <p className="story-meta" data-animate={plan.animate.map((a) => a.kind).join(',')}>
          编排：show {plan.show.length} · dim {plan.dim.length} · animate{' '}
          {plan.animate.map((a) => a.kind).join('/') || '—'}
        </p>
      </article>
      <div className="story-actions">
        <button
          type="button"
          disabled={safeChapter <= 1}
          onClick={() => setChapter(safeChapter - 1)}
        >
          ◀ 上一章
        </button>
        <button
          type="button"
          disabled={safeChapter >= total}
          onClick={() => setChapter(safeChapter + 1)}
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
