import { useEffect, useRef, useState, type InputHTMLAttributes } from 'react';
import { YEAR_RANGE } from '@/map/url';

export const YEAR_INPUT_MIN = YEAR_RANGE[0];
export const YEAR_INPUT_MAX = YEAR_RANGE[1];

/** 夹紧到 907–1368；非有限数回退到 fallback。 */
export function clampYearInput(year: number, fallback: number): number {
  if (!Number.isFinite(year)) return fallback;
  return Math.min(YEAR_INPUT_MAX, Math.max(YEAR_INPUT_MIN, Math.trunc(year)));
}

type Props = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange' | 'onBlur' | 'onKeyDown' | 'type' | 'min' | 'max'
> & {
  /** 当前已提交的有效年份（store / 本地 state / URL 同步后的值）。 */
  year: number;
  /** 提交一个已夹紧到 [907, 1368] 的整数年份。 */
  onCommit: (year: number) => void;
};

/**
 * 年份数字输入框（TR-218 P2-1）：本地字符串草稿态。
 * - 退格清空不会把 Number("") === 0 写入年份；
 * - 输入 3–4 位且落在 [907, 1368] 内的整数时实时提交；
 * - 失焦 / 回车时提交并夹紧到 [907, 1368]，空值或非法值恢复为当前有效年份；
 * - 外部年份变化（store / URL）时同步草稿。
 */
export function YearNumberInput({ year, onCommit, ...rest }: Props) {
  const [draft, setDraft] = useState(() => String(year));
  const lastYear = useRef(year);

  useEffect(() => {
    if (year !== lastYear.current) {
      lastYear.current = year;
      setDraft(String(year));
    }
  }, [year]);

  const commit = (next: number) => {
    const clamped = clampYearInput(next, year);
    lastYear.current = clamped;
    setDraft(String(clamped));
    if (clamped !== year) onCommit(clamped);
  };

  const commitDraft = (raw: string) => {
    const trimmed = raw.trim();
    if (!/^-?\d+$/.test(trimmed)) {
      // 空值或非法输入：不写入，恢复当前有效年份。
      setDraft(String(year));
      return;
    }
    commit(Number(trimmed));
  };

  return (
    <input
      {...rest}
      type="number"
      inputMode="numeric"
      step={1}
      min={YEAR_INPUT_MIN}
      max={YEAR_INPUT_MAX}
      value={draft}
      onChange={(event) => {
        const raw = event.target.value;
        setDraft(raw);
        const trimmed = raw.trim();
        if (/^\d{3,4}$/.test(trimmed)) {
          const parsed = Number(trimmed);
          if (parsed >= YEAR_INPUT_MIN && parsed <= YEAR_INPUT_MAX && parsed !== year) {
            lastYear.current = parsed;
            onCommit(parsed);
          }
        }
      }}
      onBlur={(event) => commitDraft(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') commitDraft(event.currentTarget.value);
      }}
    />
  );
}
