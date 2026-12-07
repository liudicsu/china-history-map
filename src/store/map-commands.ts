import { create } from 'zustand';
import type { AdminLevelMode } from '@/map/admin-units';
import type { StoryHighlightSpec } from '@/map/story-layers';

/**
 * TR-97：课程面板与地图之间的最小通道。
 * 面板发 `go`（跳年份、飞到视野），MapView 执行；MapView 把当前年份回报到 `year`，
 * 供 scrub-to-year 题读取。`seq` 自增，同一命令重复发送也会重新执行。
 *
 * M2 2.9：`lockPlace` 锁定相机/选择/LOD；`focusUnit` 供搜索 / 今政区树选中历史单元。
 */
export interface MapCommand {
  seq: number;
  year?: number;
  camera?: { center: [number, number]; zoom: number };
  /** Select + open detail for a historical unit (search / tree). */
  focusUnit?: {
    unitId: string;
    flyTo?: { center: [number, number]; zoom?: number };
    /** Optional modern place outline id for grey dashed boundary. */
    modernPlaceId?: string | null;
  };
}

interface MapCommandState {
  command: MapCommand | null;
  year: number | null;
  lockPlace: boolean;
  /** When lockPlace is on, LOD stays at this mode (null = capture on first lock). */
  lockedAdminLevel: AdminLevelMode | null;
  modernPlaceId: string | null;
  storyHighlight: StoryHighlightSpec | null;
  /** Compare·ghost: A-year outline overlay; null = off. */
  compareGhostYear: number | null;
  go: (command: Omit<MapCommand, 'seq'>) => void;
  reportYear: (year: number) => void;
  setLockPlace: (on: boolean) => void;
  setLockedAdminLevel: (level: AdminLevelMode | null) => void;
  setModernPlaceId: (placeId: string | null) => void;
  setStoryHighlight: (spec: StoryHighlightSpec | null) => void;
  setCompareGhostYear: (year: number | null) => void;
}

export const useMapCommands = create<MapCommandState>((set, get) => ({
  command: null,
  year: null,
  lockPlace: false,
  lockedAdminLevel: null,
  modernPlaceId: null,
  storyHighlight: null,
  compareGhostYear: null,
  go: (command) => set({ command: { ...command, seq: (get().command?.seq ?? 0) + 1 } }),
  reportYear: (year) => {
    if (get().year !== year) set({ year });
  },
  setLockPlace: (on) => {
    if (!on) set({ lockPlace: false, lockedAdminLevel: null });
    else set({ lockPlace: true });
  },
  setLockedAdminLevel: (level) => set({ lockedAdminLevel: level }),
  setModernPlaceId: (placeId) => set({ modernPlaceId: placeId }),
  setStoryHighlight: (spec) => set({ storyHighlight: spec }),
  setCompareGhostYear: (year) => set({ compareGhostYear: year }),
}));
