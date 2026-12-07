import { create } from 'zustand';

/**
 * Story mode session state (DESIGN §3.2 `story` + §8.1 explore/narrative).
 * `exploring === true` means 自由探索 (map unlocked); false = 回到叙事.
 */
interface StorySessionState {
  storyId: string | null;
  /** 1-based chapter index (URL `ch=`). */
  chapter: number;
  playing: boolean;
  exploring: boolean;
  openStory: (storyId: string, chapter?: number) => void;
  setChapter: (chapter: number) => void;
  setPlaying: (playing: boolean) => void;
  setExploring: (exploring: boolean) => void;
  freeExplore: () => void;
  returnToNarrative: () => void;
  closeStory: () => void;
}

export const useStorySession = create<StorySessionState>((set) => ({
  storyId: null,
  chapter: 1,
  playing: false,
  exploring: false,
  openStory: (storyId, chapter = 1) =>
    set({
      storyId,
      chapter: Math.max(1, chapter),
      playing: false,
      exploring: false,
    }),
  setChapter: (chapter) => set({ chapter: Math.max(1, chapter), exploring: false }),
  setPlaying: (playing) => set({ playing }),
  setExploring: (exploring) =>
    set((state) => ({ exploring, playing: exploring ? false : state.playing })),
  freeExplore: () => set({ exploring: true, playing: false }),
  returnToNarrative: () => set({ exploring: false }),
  closeStory: () => set({ storyId: null, chapter: 1, playing: false, exploring: false }),
}));
