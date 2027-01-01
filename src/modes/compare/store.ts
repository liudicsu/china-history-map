import { create } from 'zustand';
import { clampYearInput } from '@/timeline/year-clamp';
import type { CompareSubMode, DiffListItem } from './types';

type CompareState = {
  active: boolean;
  /** 当前对比由新手引导第 3 步演示打开；其他入口打开或关闭对比时清除。 */
  guidedDemo: boolean;
  yearA: number;
  yearB: number;
  cmp: CompareSubMode;
  pos: number;
  level: string;
  cameraSync: boolean;
  /** Mobile <768: only swipe|diff exposed in UI. */
  selectedId: string | null;
  selectedItem: DiffListItem | null;
  kindFilter: Set<string> | null;
  open: (init?: Partial<Pick<CompareState, 'yearA' | 'yearB' | 'cmp' | 'pos'>>) => void;
  close: () => void;
  setYearA: (y: number) => void;
  setYearB: (y: number) => void;
  swapYears: () => void;
  setCmp: (c: CompareSubMode) => void;
  setPos: (p: number) => void;
  nudgePos: (delta: number) => void;
  setCameraSync: (v: boolean) => void;
  selectItem: (item: DiffListItem | null) => void;
  setKindFilter: (kinds: Set<string> | null) => void;
};

export const useCompareSession = create<CompareState>((set, get) => ({
  active: false,
  guidedDemo: false,
  yearA: 955,
  yearB: 1111,
  cmp: 'swipe',
  pos: 0.5,
  level: 'county',
  cameraSync: true,
  selectedId: null,
  selectedItem: null,
  kindFilter: null,
  open: (init) =>
    set({
      active: true,
      guidedDemo: false,
      yearA: clampYearInput(init?.yearA ?? get().yearA, get().yearA),
      yearB: clampYearInput(init?.yearB ?? get().yearB, get().yearB),
      cmp: init?.cmp ?? get().cmp,
      pos: init?.pos ?? get().pos,
    }),
  close: () => set({ active: false, guidedDemo: false, selectedId: null, selectedItem: null }),
  // 兜底夹紧到 [907, 1368]；非有限数保持当前年份（TR-218 P2-1）。
  setYearA: (yearA) => set({ yearA: clampYearInput(yearA, get().yearA) }),
  setYearB: (yearB) => set({ yearB: clampYearInput(yearB, get().yearB) }),
  swapYears: () => {
    const { yearA, yearB } = get();
    set({ yearA: yearB, yearB: yearA });
  },
  setCmp: (cmp) => set({ cmp, selectedId: null, selectedItem: null }),
  setPos: (pos) => set({ pos: Math.min(1, Math.max(0, pos)) }),
  nudgePos: (delta) => {
    const next = Math.min(1, Math.max(0, get().pos + delta));
    set({ pos: next });
  },
  setCameraSync: (cameraSync) => set({ cameraSync }),
  selectItem: (item) => set({ selectedId: item?.id ?? null, selectedItem: item }),
  setKindFilter: (kindFilter) => set({ kindFilter }),
}));
