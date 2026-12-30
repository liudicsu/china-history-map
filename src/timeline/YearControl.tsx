import { useEffect, useMemo, useRef, useState } from 'react';
import { formatTimelineAriaValueText } from '@/a11y/table-views';
import type { EraIndex } from '@/lib/era';
import { getCachedEraIndex, loadEraIndex } from '@/lib/era/load';
import { YEAR_RANGE } from '@/map/url';
import { useShortcuts } from '@/store/shortcuts';

export function YearControl({
  year,
  onChange,
}: {
  year: number;
  onChange: (year: number) => void;
}) {
  const sliderIndex = year - YEAR_RANGE[0];
  const sliderMax = YEAR_RANGE[1] - YEAR_RANGE[0];
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(year));
  const [eraIndex, setEraIndex] = useState<EraIndex | null>(() => getCachedEraIndex());
  const playing = useShortcuts((s) => s.timelinePlaying);
  const setPlaying = useShortcuts((s) => s.setTimelinePlaying);
  const togglePlaying = useShortcuts((s) => s.toggleTimelinePlaying);
  const numberInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (eraIndex) return;
    let cancelled = false;
    void loadEraIndex(import.meta.env.BASE_URL).then((idx) => {
      if (!cancelled && idx) setEraIndex(idx);
    });
    return () => {
      cancelled = true;
    };
  }, [eraIndex]);

  const ariaValueText = useMemo(() => {
    const yearLabel = eraIndex ? eraIndex.getYearLabels(year) : null;
    return formatTimelineAriaValueText(year, yearLabel);
  }, [eraIndex, year]);

  useEffect(() => {
    useShortcuts.getState().registerMapHandlers({
      focusYearInput: () => {
        const el = numberInputRef.current;
        if (!el) return;
        el.focus();
        el.select();
      },
    });
  }, []);

  const goPrev = () => {
    setPlaying(false);
    if (year > YEAR_RANGE[0]) onChange(year - 1);
  };
  const goNext = () => {
    setPlaying(false);
    if (year < YEAR_RANGE[1]) onChange(year + 1);
  };

  useEffect(() => {
    if (!playing) return;
    if (year >= YEAR_RANGE[1]) {
      const stopId = window.setTimeout(() => setPlaying(false), 0);
      return () => window.clearTimeout(stopId);
    }
    const timer = window.setTimeout(() => {
      onChange(Math.min(YEAR_RANGE[1], year + 1));
    }, 450);
    return () => window.clearTimeout(timer);
  }, [playing, year, onChange, setPlaying]);

  const commitDraft = (raw: string) => {
    setEditing(false);
    if (!/^-?\d+$/.test(raw.trim())) return;
    setPlaying(false);
    onChange(Number(raw.trim()));
  };

  const atStart = year <= YEAR_RANGE[0];
  const atEnd = year >= YEAR_RANGE[1];

  return (
    <div className="year-control" data-testid="year-control">
      <button type="button" aria-label="上一年" disabled={atStart} onClick={goPrev}>
        ‹
      </button>
      <button
        type="button"
        className="year-control-play"
        data-testid="year-play-toggle"
        aria-label={playing ? '暂停播放' : '播放年份'}
        aria-pressed={playing}
        disabled={atEnd && !playing}
        onClick={() => togglePlaying()}
      >
        {playing ? '❚❚' : '▶'}
      </button>
      <div className="year-control-ribbon" data-testid="year-control-ribbon">
        <input
          type="range"
          role="slider"
          min={0}
          max={Math.max(0, sliderMax)}
          value={sliderIndex < 0 ? 0 : sliderIndex}
          aria-label="年份"
          aria-valuemin={YEAR_RANGE[0]}
          aria-valuemax={YEAR_RANGE[1]}
          aria-valuenow={year}
          aria-valuetext={ariaValueText}
          data-testid="year-slider"
          onChange={(event) => {
            setPlaying(false);
            const i = Number(event.target.value);
            onChange(YEAR_RANGE[0] + i);
          }}
        />
      </div>
      <input
        ref={numberInputRef}
        type="number"
        inputMode="numeric"
        step={1}
        data-testid="year-input"
        value={editing ? draft : String(year)}
        aria-label="年份数字"
        onFocus={() => {
          setDraft(String(year));
          setEditing(true);
        }}
        onChange={(event) => {
          // Enter 提交不移走焦点；下一次输入仍须重新进入草稿编辑态。
          setEditing(true);
          setDraft(event.target.value);
        }}
        onBlur={(event) => commitDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commitDraft((event.target as HTMLInputElement).value);
        }}
      />
      <button type="button" aria-label="下一年" disabled={atEnd} onClick={goNext}>
        ›
      </button>
      <span className="year-control-label">{year} 年</span>
    </div>
  );
}
