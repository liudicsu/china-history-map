import { create } from 'zustand';
import type { PricePurpose } from '@/lib/price';

export type PriceCardTab = 'card' | 'converter';

interface PriceCardState {
  open: boolean;
  activeTab: PriceCardTab;
  /** null means auto-match current timeline year (no extrapolation). */
  selectedPresetId: string | null;
  purpose: PricePurpose;
  openCard: (opts?: {
    tab?: PriceCardTab;
    presetId?: string | null;
    purpose?: PricePurpose;
  }) => void;
  toggleCard: () => void;
  closeCard: () => void;
  setActiveTab: (tab: PriceCardTab) => void;
  setSelectedPresetId: (presetId: string | null) => void;
  setPurpose: (purpose: PricePurpose) => void;
}

export const usePriceCard = create<PriceCardState>((set) => ({
  open: false,
  activeTab: 'card',
  selectedPresetId: null,
  purpose: 'goods',
  openCard: (opts) =>
    set((s) => ({
      open: true,
      activeTab: opts?.tab ?? s.activeTab,
      selectedPresetId: opts && 'presetId' in opts ? (opts.presetId ?? null) : s.selectedPresetId,
      purpose: opts?.purpose ?? s.purpose,
    })),
  toggleCard: () => set((s) => ({ open: !s.open })),
  closeCard: () => set({ open: false }),
  setActiveTab: (activeTab) => set({ activeTab }),
  setSelectedPresetId: (selectedPresetId) => set({ selectedPresetId }),
  setPurpose: (purpose) => set({ purpose }),
}));
