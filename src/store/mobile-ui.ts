import { create } from 'zustand';
import type { DrawerSnap } from '@/mobile/layout-model';

export interface MobileSelectedSummary {
  unitId: string;
  label: string;
  level: string;
  lifespan: string;
  overlapCount: number;
}

export interface MobileMultiSelectItem {
  unitId: string;
  label: string;
  level: string;
}

export interface MobileLongPressState {
  lng: number;
  lat: number;
  x: number;
  y: number;
  hitUnit: MobileMultiSelectItem | null;
}

interface MobileUiState {
  drawerSnap: DrawerSnap;
  menuOpen: boolean;
  placeTreeOpen: boolean;
  selectedSummary: MobileSelectedSummary | null;
  multiSelected: MobileMultiSelectItem[];
  longPress: MobileLongPressState | null;
  terrainEnabled: boolean;
  terrainDisabled: boolean;
  terrainDisableReason: string | null;
  hukouEnabled: boolean;
  caoyunEnabled: boolean;
  profileActive: boolean;
  /** MapView registers imperative action handlers so the ≡ menu can control map tools cleanly. */
  mapActions: {
    toggleTerrain?: () => void;
    toggleProfile?: () => void;
    toggleHukou?: () => void;
    toggleCaoyun?: () => void;
    clearSelection?: () => void;
    openDetail?: (unitId: string) => void;
    startProfileAt?: (point: { lng: number; lat: number }) => void;
  };
  setDrawerSnap: (snap: DrawerSnap) => void;
  setMenuOpen: (open: boolean) => void;
  toggleMenu: () => void;
  setPlaceTreeOpen: (open: boolean) => void;
  setSelectedSummary: (summary: MobileSelectedSummary | null) => void;
  addMultiSelect: (item: MobileMultiSelectItem) => void;
  clearMultiSelect: () => void;
  setLongPress: (lp: MobileLongPressState | null) => void;
  syncMapStatus: (
    patch: Partial<
      Pick<
        MobileUiState,
        | 'terrainEnabled'
        | 'terrainDisabled'
        | 'terrainDisableReason'
        | 'hukouEnabled'
        | 'caoyunEnabled'
        | 'profileActive'
      >
    >,
  ) => void;
  registerMapActions: (actions: MobileUiState['mapActions']) => void;
}

export const useMobileUi = create<MobileUiState>((set) => ({
  drawerSnap: 'collapsed',
  menuOpen: false,
  placeTreeOpen: false,
  selectedSummary: null,
  multiSelected: [],
  longPress: null,
  terrainEnabled: false,
  terrainDisabled: false,
  terrainDisableReason: null,
  hukouEnabled: false,
  caoyunEnabled: false,
  profileActive: false,
  mapActions: {},
  setDrawerSnap: (drawerSnap) => set({ drawerSnap }),
  setMenuOpen: (menuOpen) => set({ menuOpen }),
  toggleMenu: () => set((s) => ({ menuOpen: !s.menuOpen })),
  setPlaceTreeOpen: (placeTreeOpen) => set({ placeTreeOpen }),
  setSelectedSummary: (selectedSummary) => set({ selectedSummary }),
  addMultiSelect: (item) =>
    set((s) => {
      if (s.multiSelected.some((x) => x.unitId === item.unitId)) return s;
      return { multiSelected: [...s.multiSelected, item] };
    }),
  clearMultiSelect: () => set({ multiSelected: [] }),
  setLongPress: (longPress) => set({ longPress }),
  syncMapStatus: (patch) => set(patch),
  registerMapActions: (mapActions) => set({ mapActions }),
}));
