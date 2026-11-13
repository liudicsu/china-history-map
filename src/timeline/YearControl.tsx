import { useState } from 'react';
import { YEAR_RANGE } from '@/map/url';

export function YearControl({
  year,
  years,
  onChange,
}: {
  year: number;
  years: readonly number[];
  onChange: (year: number) => void;
}) {
  const hasIndex = years.length > 0;
  const sliderIndex = hasIndex ? Math.max(0, years.indexOf(year)) : year - YEAR_RANGE[0];
  const sliderMax = hasIndex ? years.length - 1 : YEAR_RANGE[1] - YEAR_RANGE[0];
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(year));

  const goPrev = () => {
    if (!hasIndex) {
      onChange(year - 1);
      return;
    }
    const i = years.indexOf(year);
    if (i > 0) onChange(years[i - 1]!);
  };
  const goNext = () => {
    if (!hasIndex) {
      onChange(year + 1);
      return;
    }
    const i = years.indexOf(year);
    if (i >= 0 && i < years.length - 1) onChange(years[i + 1]!);
  };

  const commitDraft = (raw: string) => {
    setEditing(false);
    if (!/^-?\d+$/.test(raw.trim())) return;
    onChange(Number(raw.trim()));
  };

  const atStart = hasIndex ? years[0] === year : year <= YEAR_RANGE[0];
  const atEnd = hasIndex ? years[years.length - 1] === year : year >= YEAR_RANGE[1];

  return (
    <div className="year-control" data-testid="year-control">
      <button type="button" aria-label="上一年" disabled={atStart} onClick={goPrev}>
        ‹
      </button>
      <input
        type="range"
        min={0}
        max={Math.max(0, sliderMax)}
        value={sliderIndex < 0 ? 0 : sliderIndex}
        aria-label="年份"
        aria-valuetext={`${year} 年`}
        onChange={(event) => {
          const i = Number(event.target.value);
          if (hasIndex) onChange(years[i] ?? year);
          else onChange(YEAR_RANGE[0] + i);
        }}
      />
      <input
        type="number"
        inputMode="numeric"
        step={1}
        value={editing ? draft : String(year)}
        aria-label="年份数字"
        onFocus={() => {
          setDraft(String(year));
          setEditing(true);
        }}
        onChange={(event) => setDraft(event.target.value)}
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
