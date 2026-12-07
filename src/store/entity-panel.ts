import { create } from 'zustand';

interface EntityPanelState {
  entityId: string | null;
  open: boolean;
  openEntity: (id: string) => void;
  close: () => void;
}

/** M2 2.8 — which unit the EntityPanel shows. */
export const useEntityPanel = create<EntityPanelState>((set) => ({
  entityId: null,
  open: false,
  openEntity: (id) => set({ entityId: id, open: true }),
  close: () => set({ open: false }),
}));
