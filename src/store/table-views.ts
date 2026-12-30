import { create } from 'zustand';
import type { ActiveRouteSnapshot, PaintedRegimeRef, TableViewTabId } from '@/a11y/table-views';

interface TableViewsState {
  open: boolean;
  activeTab: TableViewTabId;
  routeSnapshot: ActiveRouteSnapshot | null;
  paintedRegimes: PaintedRegimeRef[];
  setOpen: (open: boolean) => void;
  toggleOpen: () => void;
  setActiveTab: (tab: TableViewTabId) => void;
  setRouteSnapshot: (snapshot: ActiveRouteSnapshot | null) => void;
  setPaintedRegimes: (regimes: PaintedRegimeRef[]) => void;
}

export const useTableViews = create<TableViewsState>((set) => ({
  open: false,
  activeTab: 'regimes',
  routeSnapshot: null,
  paintedRegimes: [],
  setOpen: (open) => set({ open }),
  toggleOpen: () => set((s) => ({ open: !s.open })),
  setActiveTab: (activeTab) => set({ activeTab }),
  setRouteSnapshot: (routeSnapshot) => set({ routeSnapshot }),
  setPaintedRegimes: (paintedRegimes) => set({ paintedRegimes }),
}));
