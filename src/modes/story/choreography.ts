/**
 * Chapter choreography planner (DESIGN §8.2).
 * Pure functions: turn a chapter into camera / show / dim / animate actions.
 * MapView applies camera via map-commands; feature-state highlight is planned
 * here for later layer wiring (3.4 will light work:bian-he etc.).
 */
import type { StoryAnimate, StoryChapter } from '../../../schema/story';

export interface ChoreographyPlan {
  t: number;
  camera: {
    center: [number, number];
    zoom: number;
    pitch: number;
    bearing: number;
    durationMs: number;
  };
  show: string[];
  dim: string[];
  animate: StoryAnimate[];
  numbers: NonNullable<StoryChapter['numbers']>;
  charts: string[];
}

export function planChapterChoreography(chapter: StoryChapter): ChoreographyPlan {
  const camera = chapter.camera;
  return {
    t: chapter.t,
    camera: {
      center: [camera.center[0], camera.center[1]],
      zoom: camera.zoom,
      pitch: camera.pitch ?? 0,
      bearing: camera.bearing ?? 0,
      durationMs: camera.durationMs ?? 2500,
    },
    show: [...(chapter.show ?? [])],
    dim: [...(chapter.dim ?? [])],
    animate: [...(chapter.animate ?? [])],
    numbers: [...(chapter.numbers ?? [])],
    charts: [...(chapter.charts ?? [])],
  };
}

/** prefers-reduced-motion: keep targets, drop timed grow/flow/pulse/morph/march. */
export function planForReducedMotion(plan: ChoreographyPlan): ChoreographyPlan {
  return {
    ...plan,
    camera: { ...plan.camera, durationMs: 0 },
    animate: plan.animate.map((step) => ({ ...step, durationMs: 0 })),
  };
}
