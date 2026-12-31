/**
 * M3 3.3 acceptance — story engine smoke (TASKS 3.3; TR-166).
 * Does not require the unfinished accept:m3 3.4 six-chapter stories.
 */
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { checkQuote } from '../../scripts/validate/quotes';
import {
  buildStoriesBundle,
  chapterFromParam,
  loadStories,
  validateStory,
} from '../../scripts/lib/stories';
import { runStoriesBuild } from '../../scripts/build/stories';
import {
  parseChapterParam,
  parseModeParam,
  parseStoryParam,
  withModeParam,
  withStoryParams,
} from '../../src/map/url';
import { planChapterChoreography } from '../../src/modes/story/choreography';
import {
  applyStoryFeatureStates,
  filterStoryGeomsByYear,
  isStoryGeomActiveAt,
  type StoryGeomFeature,
} from '../../src/map/story-layers';
import { collectStoryGeoms } from '../../scripts/build/story-geoms';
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

  it('@m3 yaml→JSON build excludes engine-smoke fixture and outputs only 3 real stories', () => {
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
    ) as { stories: { id: string }[] };
    expect(bundle.stories).toEqual([]);

    const withFixtures = buildStoriesBundle(loadStories(SCRATCH_BUILD).stories, {
      includeFixtures: true,
    });
    expect(withFixtures.stories[0]?.id).toBe('engine-smoke');

    const prodBundle = buildStoriesBundle(loadStories(ROOT).stories);
    expect(prodBundle.stories.map((s) => s.id)).toEqual([
      'bian-river',
      'huanghe-beiliu',
      'song-jin-huaiqin',
    ]);
    expect(prodBundle.stories.some((s) => s.id === 'engine-smoke')).toBe(false);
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

describe('M3 3.4 formal stories', () => {
  it('@m3 bian-river and huanghe-beiliu each have ≥6 chapters with t/camera/sources', () => {
    const { stories, issues } = loadStories(ROOT);
    const errors = issues.filter((i) => i.level === 'error');
    expect(errors, JSON.stringify(errors)).toEqual([]);
    for (const id of ['bian-river', 'huanghe-beiliu'] as const) {
      const story = stories.find((s) => s.id === id);
      expect(story, id).toBeTruthy();
      expect(story!.chapters.length).toBeGreaterThanOrEqual(6);
      for (const [i, ch] of story!.chapters.entries()) {
        expect(typeof ch.t, `${id}[${i}].t`).toBe('number');
        expect(ch.camera?.center?.length, `${id}[${i}].camera`).toBe(2);
        expect(ch.sources?.length, `${id}[${i}].sources`).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('@m4 song-jin-huaiqin has DESIGN §8.3 chapters with t/camera/sources and 3D passes', () => {
    const { stories, issues } = loadStories(ROOT);
    expect(issues.filter((i) => i.level === 'error')).toEqual([]);
    const story = stories.find((s) => s.id === 'song-jin-huaiqin');
    expect(story).toBeTruthy();
    expect(story!.title).toBe('宋金对峙：淮河—秦岭一线');
    expect(story!.chapters.length).toBeGreaterThanOrEqual(10);
    const ids = story!.chapters.map((c) => c.id);
    expect(ids).toContain('jingkang-1127');
    expect(ids).toContain('fuping-1130');
    expect(ids).toContain('shaoxing-heyi-1141');
    expect(ids).toContain('caishi-1161');
    expect(ids).toContain('kaixi-1206');
    expect(ids).toContain('caizhou-1234');
    expect(ids).toContain('diaoyucheng-1259');
    expect(ids).toContain('yashan-1279');
    expect(ids).toContain('jianmen-3d');
    expect(ids).toContain('tongguan-3d');
    for (const ch of story!.chapters) {
      expect(typeof ch.t).toBe('number');
      expect(ch.camera?.center?.length).toBe(2);
      expect(Array.isArray(ch.sources) && ch.sources.length >= 1).toBe(true);
    }
    const jianmen = story!.chapters.find((c) => c.id === 'jianmen-3d')!;
    expect(jianmen.show).toContain('pass:jianmen');
    expect(jianmen.camera.pitch).toBeGreaterThan(0);
    const tongguan = story!.chapters.find((c) => c.id === 'tongguan-3d')!;
    expect(tongguan.show).toContain('pass:tongguan');
    expect(tongguan.camera.pitch).toBeGreaterThan(0);
    expect(jianmen.quote).toBeUndefined();
    expect(tongguan.quote).toBeUndefined();
  });

  it('@m3 /?m=story&story=bian-river&ch=2 sets that chapter t and highlights work:bian-he', () => {
    const { stories } = loadStories(ROOT);
    const story = stories.find((s) => s.id === 'bian-river')!;
    const ch = chapterFromParam(2, story);
    expect(ch).toBeTruthy();
    expect(ch!.show).toContain('work:bian-he');
    expect(typeof ch!.t).toBe('number');
    const plan = planChapterChoreography(ch!);
    expect(plan.t).toBe(ch!.t);
    expect(plan.show).toContain('work:bian-he');
  });

  it('@m3 formal story quotes pass quotes.ts (frozen only)', () => {
    const { stories } = loadStories(ROOT);
    const frozen = join(ROOT, 'data-src/wikisource-frozen');
    for (const id of ['bian-river', 'huanghe-beiliu'] as const) {
      const story = stories.find((s) => s.id === id)!;
      for (const ch of story.chapters) {
        if (!ch.quote?.text || !ch.quote.locator) continue;
        const result = checkQuote(ch.quote.text, ch.quote.locator, frozen);
        expect(result.ok, `${id}/${ch.id}: ${result.reason}`).toBe(true);
      }
    }
  });

  it('@m3 quote chapters lock t to parent-verified annal years', () => {
    const { stories } = loadStories(ROOT);
    const bian = stories.find((s) => s.id === 'bian-river')!;
    const byId = Object.fromEntries(bian.chapters.map((c) => [c.id, c]));
    expect(byId['wu-zhang-guangji']?.t).toBe(961);
    expect(byId['wu-zhang-guangji']?.quote?.text).toBe('疏五丈河');
    expect(byId['jun-bian-he']?.t).toBe(964);
    expect(byId['jun-bian-he']?.quote?.text).toBe('浚汴河');
    expect(byId['huimin-he']?.t).toBe(975);
    expect(byId['huimin-he']?.quote?.text).toBe('幸惠民河觀築堰');
    expect(byId['huimin-he']?.quote?.source).toMatch(/太祖/);
    expect(byId['jinshui-he']?.t).toBe(976);
    expect(byId['jinshui-he']?.quote?.text).toBe('觀漁金水河');
    expect(byId['jinshui-he']?.quote?.source).toMatch(/太祖/);
    // 浚汴 must follow 五丈 after year reorder
    const ids = bian.chapters.map((c) => c.id);
    expect(ids.indexOf('wu-zhang-guangji')).toBeLessThan(ids.indexOf('jun-bian-he'));

    const hh = stories.find((s) => s.id === 'huanghe-beiliu')!;
    const h = Object.fromEntries(hh.chapters.map((c) => [c.id, c]));
    expect(h['shanghu-beiliu']?.t).toBe(1048);
    expect(h['huihe-debate']?.t).toBe(1072);
    expect(h['huihe-debate']?.quote?.text).toBe('昨修二股，費至少而公私田皆出');
    expect(h['liangshan-expansion']?.t).toBe(1082);
    expect(h['liangshan-expansion']?.quote?.text).toBe('歸納梁山濼');
  });

  it('@m3 1060 ergu and 1128 chapters do not misuse stand-in quotes', () => {
    const { stories } = loadStories(ROOT);
    const hh = stories.find((s) => s.id === 'huanghe-beiliu')!;
    const ergu = hh.chapters.find((c) => c.id === 'ergu-dongliu')!;
    expect(ergu.t).toBe(1060);
    expect(ergu.quote).toBeUndefined();
    const du = hh.chapters.find((c) => c.id === 'du-chong-1128')!;
    expect(du.quote).toBeUndefined();
  });

  it('TR-217 P1-3: rejects internal engineering jargon in formal story reader-facing fields while allowing verbatim quotes', () => {
    const { stories, issues } = loadStories(ROOT);
    expect(issues.filter((i) => i.level === 'error')).toHaveLength(0);
    expect(issues.filter((i) => i.level === 'warn')).toHaveLength(0);

    const sample = structuredClone(stories.find((s) => s.id === 'bian-river')!);
    sample.chapters[0].text = '本票不设 quote，复用 pass:jianmen 与 DEM。';
    const badIssues = validateStory(sample, 'data-src/stories/bian-river.yaml', ROOT);
    expect(
      badIssues.some(
        (i) =>
          i.level === 'error' &&
          i.path === '$.chapters[0].text' &&
          i.message.includes('内部工程术语'),
      ),
    ).toBe(true);

    // Verbatim quote.text & locator.page (e.g. 卷001) are never flagged as reader jargon
    const cleanIssues = validateStory(
      stories.find((s) => s.id === 'bian-river')!,
      'data-src/stories/bian-river.yaml',
      ROOT,
    );
    expect(cleanIssues.filter((i) => i.message.includes('内部工程术语'))).toHaveLength(0);
  });
});

describe('M3 3.4 story geom highlight helpers', () => {
  it('@m3 year filter keeps water/works in half-open windows', () => {
    const features = collectStoryGeoms(ROOT) as StoryGeomFeature[];
    expect(features.some((f) => f.properties.id === 'work:bian-he')).toBe(true);
    const at1100 = filterStoryGeomsByYear(features, 1100);
    expect(at1100.some((f) => f.properties.id === 'work:bian-he')).toBe(true);
    expect(at1100.some((f) => f.properties.id === 'water:yellow-river:1048-beiliu')).toBe(true);
    const at1047 = filterStoryGeomsByYear(features, 1047);
    expect(at1047.some((f) => f.properties.id === 'water:yellow-river:han-course-907-1048')).toBe(
      true,
    );
    expect(at1047.some((f) => f.properties.id === 'water:yellow-river:1048-beiliu')).toBe(false);
  });

  it('@m3 applyStoryFeatureStates sets highlight then clears', () => {
    const calls: Array<{ id: string; state: Record<string, boolean> }> = [];
    const map = {
      setFeatureState: (target: { source: string; id: string }, state: Record<string, boolean>) => {
        calls.push({ id: target.id, state });
      },
    };
    applyStoryFeatureStates(
      map as never,
      { show: ['work:bian-he'], dim: ['work:huimin-he'] },
      null,
    );
    expect(calls.some((c) => c.id === 'work:bian-he' && c.state.storyHighlight === true)).toBe(
      true,
    );
    expect(calls.some((c) => c.id === 'work:huimin-he' && c.state.storyDim === true)).toBe(true);
    const n = calls.length;
    applyStoryFeatureStates(map as never, null, {
      show: ['work:bian-he'],
      dim: ['work:huimin-he'],
    });
    expect(calls.length).toBeGreaterThan(n);
    expect(
      isStoryGeomActiveAt(
        { id: 'work:bian-he', type: 'work', validFrom: 907, validTo: 1280 },
        1129,
      ),
    ).toBe(true);
  });
});
