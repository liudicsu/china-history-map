/**
 * M3 3.3 acceptance — story engine smoke (TASKS 3.3; TR-166).
 * Does not require the unfinished accept:m3 3.4 six-chapter stories.
 */
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { checkQuote } from '../../scripts/validate/quotes';
import { buildStoriesBundle, chapterFromParam, loadStories } from '../../scripts/lib/stories';
import { runStoriesBuild } from '../../scripts/build/stories';
import {
  parseChapterParam,
  parseModeParam,
  parseStoryParam,
  withModeParam,
  withStoryParams,
} from '../../src/map/url';
import { planChapterChoreography } from '../../src/modes/story/choreography';
import { pickScrollyChapter, shouldApplyScrollyChapter } from '../../src/modes/story/scrolly';
import { useStorySession } from '../../src/modes/story/store';

const ROOT = process.cwd();
const FIXTURE_QUOTES = join(ROOT, 'tests/fixtures/wikisource');
const SCRATCH_BUILD = mkdtempSync(join(tmpdir(), 'chm-stories-build-'));

describe('M3 3.3 story engine', () => {
  afterAll(() => {
    rmSync(SCRATCH_BUILD, { recursive: true, force: true });
  });

  it('@m3 loads data-src/stories yaml with DESIGN choreography fields', () => {
    const { stories, issues } = loadStories(ROOT);
    const errors = issues.filter((i) => i.level === 'error');
    expect(errors, JSON.stringify(errors)).toEqual([]);
    expect(stories.length).toBeGreaterThanOrEqual(1);
    const smoke = stories.find((s) => s.id === 'engine-smoke');
    expect(smoke).toBeTruthy();
    expect(smoke!.chapters.length).toBeGreaterThanOrEqual(2);
    const ch0 = smoke!.chapters[0]!;
    expect(ch0.camera.center).toHaveLength(2);
    expect(ch0.show?.length).toBeGreaterThanOrEqual(1);
    expect(ch0.animate?.some((a) => a.kind === 'grow')).toBe(true);
    expect(ch0.quote?.text).toBe('吴城邗，沟通江淮');
  });

  it('@m3 fixture quote passes quotes.ts against fixtures/wikisource', () => {
    const { stories } = loadStories(ROOT);
    const quote = stories.find((s) => s.id === 'engine-smoke')!.chapters[0]!.quote!;
    const result = checkQuote(quote.text, quote.locator!, FIXTURE_QUOTES);
    expect(result.ok, result.reason).toBe(true);
  });

  it('@m3 yaml→JSON build writes stories bundle', () => {
    mkdirSync(join(SCRATCH_BUILD, 'data-src/stories'), { recursive: true });
    mkdirSync(join(SCRATCH_BUILD, 'data-src/wikisource-frozen/左传'), { recursive: true });
    mkdirSync(join(SCRATCH_BUILD, 'tests/fixtures/wikisource/左传'), { recursive: true });
    writeFileSync(
      join(SCRATCH_BUILD, 'data-src/stories/engine-smoke.yaml'),
      readFileSync(join(ROOT, 'data-src/stories/engine-smoke.yaml')),
    );
    writeFileSync(
      join(SCRATCH_BUILD, 'tests/fixtures/wikisource/左传/哀公.txt'),
      readFileSync(join(FIXTURE_QUOTES, '左传/哀公.txt')),
    );
    writeFileSync(
      join(SCRATCH_BUILD, 'data-src/wikisource-frozen/左传/哀公.txt'),
      readFileSync(join(ROOT, 'data-src/wikisource-frozen/左传/哀公.txt')),
    );
    runStoriesBuild(SCRATCH_BUILD);
    const bundle = JSON.parse(
      readFileSync(join(SCRATCH_BUILD, 'public/data/core/stories.json'), 'utf8'),
    ) as { stories: unknown[] };
    expect(bundle.stories.length).toBe(1);
    const fromLoad = buildStoriesBundle(loadStories(SCRATCH_BUILD).stories);
    expect(fromLoad.stories[0]?.id).toBe('engine-smoke');
  });

  it('@m3 URL parses m=story&story=&ch= (1-based chapter)', () => {
    const search = '?m=story&story=engine-smoke&ch=2&t=1100';
    expect(parseModeParam(search)).toBe('story');
    expect(parseStoryParam(search)).toBe('engine-smoke');
    expect(parseChapterParam(search)).toBe(2);
    const { stories } = loadStories(ROOT);
    const smoke = stories.find((s) => s.id === 'engine-smoke')!;
    expect(chapterFromParam(2, smoke)?.id).toBe('huainan-song');
    const next = withStoryParams(withModeParam('', 'story'), 'engine-smoke', 2);
    expect(next).toContain('m=story');
    expect(next).toContain('story=engine-smoke');
    expect(next).toContain('ch=2');
  });

  it('@m3 free-explore / return-to-narrative toggles session state', () => {
    useStorySession.getState().closeStory();
    useStorySession.getState().openStory('engine-smoke', 1);
    expect(useStorySession.getState().exploring).toBe(false);
    useStorySession.getState().freeExplore();
    expect(useStorySession.getState().exploring).toBe(true);
    expect(useStorySession.getState().playing).toBe(false);
    useStorySession.getState().returnToNarrative();
    expect(useStorySession.getState().exploring).toBe(false);
  });

  it('@m3 choreography plan exposes camera/show/dim/animate', () => {
    const { stories } = loadStories(ROOT);
    const ch = stories.find((s) => s.id === 'engine-smoke')!.chapters[0]!;
    const plan = planChapterChoreography(ch);
    expect(plan.t).toBe(1100);
    expect(plan.show).toContain('work:huainan-canal');
    expect(plan.animate[0]?.kind).toBe('grow');
    expect(plan.camera.zoom).toBeGreaterThan(0);
  });

  it('@m3 scrolly visibility updates session chapter; explore blocks scrolly apply', () => {
    expect(
      pickScrollyChapter([
        { chapter: 1, ratio: 0.2 },
        { chapter: 2, ratio: 0.7 },
      ]),
    ).toBe(2);
    expect(pickScrollyChapter([{ chapter: 1, ratio: 0.1 }])).toBeNull();

    useStorySession.getState().closeStory();
    useStorySession.getState().openStory('engine-smoke', 1);
    expect(useStorySession.getState().chapter).toBe(1);

    const next = pickScrollyChapter([
      { chapter: 1, ratio: 0.2 },
      { chapter: 2, ratio: 0.8 },
    ]);
    expect(shouldApplyScrollyChapter(false, next, 1)).toBe(true);
    if (shouldApplyScrollyChapter(false, next, useStorySession.getState().chapter)) {
      useStorySession.getState().setChapter(next);
    }
    expect(useStorySession.getState().chapter).toBe(2);

    useStorySession.getState().freeExplore();
    const again = pickScrollyChapter([
      { chapter: 1, ratio: 0.9 },
      { chapter: 2, ratio: 0.1 },
    ]);
    expect(shouldApplyScrollyChapter(true, again, 2)).toBe(false);
    expect(useStorySession.getState().chapter).toBe(2);
    expect(useStorySession.getState().exploring).toBe(true);
  });
});
