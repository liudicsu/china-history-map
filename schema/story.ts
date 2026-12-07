/**
 * Story / chapter choreography contract (DESIGN §8.2; TASKS M3 3.3).
 * Field names match DESIGN; do not invent alternate keys.
 */

export type StoryAnimateKind = 'grow' | 'flow' | 'pulse' | 'morph' | 'march';

export interface StoryCamera {
  center: [number, number];
  zoom: number;
  pitch?: number;
  bearing?: number;
  durationMs?: number;
}

export interface StoryAnimate {
  entity: string;
  kind: StoryAnimateKind;
  durationMs?: number;
}

export interface StoryNumber {
  label: string;
  value: string;
  confidence: 'high' | 'medium' | 'low' | 'none';
}

export interface StoryQuote {
  /** Verbatim quotation; must pass scripts/validate/quotes.ts. */
  text: string;
  /** DESIGN §8.2 `source` label (human-readable). */
  source?: string;
  /** Structured locator for quotes.ts (book/page/heading/textBasis). */
  locator?: {
    book: string;
    page?: string;
    chapter?: string;
    heading?: string;
    textBasis?: string;
  };
}

export interface StoryChapter {
  id: string;
  t: number;
  title: string;
  /** Narrative body, ≤ 60 characters in DESIGN examples. */
  text: string;
  quote?: StoryQuote;
  camera: StoryCamera;
  show?: string[];
  dim?: string[];
  animate?: StoryAnimate[];
  numbers?: StoryNumber[];
  charts?: string[];
  sources?: Array<{ id: string; license: string; locator?: string; kind?: string }>;
  aiGenerated?: true;
}

export interface Story {
  id: string;
  title: string;
  cover?: { t: number; camera: StoryCamera };
  layersPreset?: string;
  chapters: StoryChapter[];
  /** D7: content entities carry the literal true when present. */
  aiGenerated?: true;
}

export interface StoriesBundle {
  stories: Story[];
}

export const STORY_ANIMATE_KINDS = ['grow', 'flow', 'pulse', 'morph', 'march'] as const;
