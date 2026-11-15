import { create } from 'zustand';

/**
 * TR-97：课程面板与地图之间的最小通道。
 * 面板发 `go`（跳年份、飞到视野），MapView 执行；MapView 把当前年份回报到 `year`，
 * 供 scrub-to-year 题读取。`seq` 自增，同一命令重复发送也会重新执行。
 */
export interface MapCommand {
  seq: number;
  year?: number;
  camera?: { center: [number, number]; zoom: number };
}

interface MapCommandState {
  command: MapCommand | null;
  year: number | null;
  go: (command: Omit<MapCommand, 'seq'>) => void;
  reportYear: (year: number) => void;
}

export const useMapCommands = create<MapCommandState>((set, get) => ({
  command: null,
  year: null,
  go: (command) => set({ command: { ...command, seq: (get().command?.seq ?? 0) + 1 } }),
  reportYear: (year) => {
    if (get().year !== year) set({ year });
  },
}));
