import { create } from 'zustand';

export interface MapOverlayStatus {
  adminSelectionOpen: boolean;
  wallPanelOpen: boolean;
  campaignPanelOpen: boolean;
  hukouPanelOpen: boolean;
  caoyunPanelOpen: boolean;
  profileActive: boolean;
}

export interface ShortcutMapHandlers {
  toggleTerrain?: () => void;
  toggleProfile?: () => void;
  clearProfile?: () => void;
  closeAdminSelection?: () => void;
  closeWallPanel?: () => void;
  closeCampaignPanel?: () => void;
  closeHukouPanel?: () => void;
  closeCaoyunPanel?: () => void;
  focusYearInput?: () => void;
}

interface ShortcutsStoreState {
  helpOpen: boolean;
  timelinePlaying: boolean;
  keyframeYears: number[];
  mapOverlays: MapOverlayStatus;
  mapHandlers: ShortcutMapHandlers;
  setHelpOpen: (open: boolean) => void;
  toggleHelp: () => void;
  setTimelinePlaying: (playing: boolean) => void;
  toggleTimelinePlaying: () => void;
  setKeyframeYears: (years: number[]) => void;
  syncMapOverlays: (patch: Partial<MapOverlayStatus>) => void;
  registerMapHandlers: (handlers: Partial<ShortcutMapHandlers>) => void;
}

export const useShortcuts = create<ShortcutsStoreState>((set) => ({
  helpOpen: false,
  timelinePlaying: false,
  keyframeYears: [],
  mapOverlays: {
    adminSelectionOpen: false,
    wallPanelOpen: false,
    campaignPanelOpen: false,
    hukouPanelOpen: false,
    caoyunPanelOpen: false,
    profileActive: false,
  },
  mapHandlers: {},
  setHelpOpen: (helpOpen) => set({ helpOpen }),
  toggleHelp: () => set((s) => ({ helpOpen: !s.helpOpen })),
  setTimelinePlaying: (timelinePlaying) => set({ timelinePlaying }),
  toggleTimelinePlaying: () => set((s) => ({ timelinePlaying: !s.timelinePlaying })),
  setKeyframeYears: (keyframeYears) => set({ keyframeYears }),
  syncMapOverlays: (patch) => set((s) => ({ mapOverlays: { ...s.mapOverlays, ...patch } })),
  registerMapHandlers: (handlers) =>
    set((s) => ({ mapHandlers: { ...s.mapHandlers, ...handlers } })),
}));
