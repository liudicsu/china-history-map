import { create } from 'zustand';

/** Stable ids for pinable / default global series (TR-180 / M5 5.2). */
export type ChartSeriesId =
  | 'global:caoyun'
  | 'global:ge-temp-pls'
  | 'global:maddison-gdppc'
  | 'global:bai-kung-y1'
  | 'global:rice-derived'
  | string;

interface ChartDockState {
  open: boolean;
  /** User-pinned global series (order preserved; max 3 shown with locals). */
  pinnedSeriesIds: ChartSeriesId[];
  /** Hover broadcast target (entity id or series id); other views may light-highlight. */
  hoverEntityId: string | null;
  setOpen: (open: boolean) => void;
  toggleOpen: () => void;
  pin: (id: ChartSeriesId) => void;
  unpin: (id: ChartSeriesId) => void;
  togglePin: (id: ChartSeriesId) => void;
  setHoverEntityId: (id: string | null) => void;
}

export const DEFAULT_GLOBAL_SERIES: readonly ChartSeriesId[] = [
  'global:caoyun',
  'global:ge-temp-pls',
  'global:maddison-gdppc',
] as const;

export const PINNABLE_GLOBALS: readonly { id: ChartSeriesId; label: string }[] = [
  { id: 'global:caoyun', label: '全国漕粮' },
  { id: 'global:ge-temp-pls', label: '温度距平' },
] as const;

export const useChartDock = create<ChartDockState>((set, get) => ({
  open: false,
  pinnedSeriesIds: [],
  hoverEntityId: null,
  setOpen: (open) => set({ open }),
  toggleOpen: () => set({ open: !get().open }),
  pin: (id) => {
    const cur = get().pinnedSeriesIds;
    if (cur.includes(id)) return;
    set({ pinnedSeriesIds: [...cur, id] });
  },
  unpin: (id) => set({ pinnedSeriesIds: get().pinnedSeriesIds.filter((x) => x !== id) }),
  togglePin: (id) => {
    if (get().pinnedSeriesIds.includes(id)) get().unpin(id);
    else get().pin(id);
  },
  setHoverEntityId: (id) => {
    if (get().hoverEntityId !== id) set({ hoverEntityId: id });
  },
}));
