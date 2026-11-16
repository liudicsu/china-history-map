import { useState } from 'react';
import { YEAR_RANGE } from '@/map/url';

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

  const goPrev = () => {
    if (year > YEAR_RANGE[0]) onChange(year - 1);
  };
  const goNext = () => {
    if (year < YEAR_RANGE[1]) onChange(year + 1);
  };

  const commitDraft = (raw: string) => {
    setEditing(false);
    if (!/^-?\d+$/.test(raw.trim())) return;
    onChange(Number(raw.trim()));
  };

  const atStart = year <= YEAR_RANGE[0];
  const atEnd = year >= YEAR_RANGE[1];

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
          onChange(YEAR_RANGE[0] + i);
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
