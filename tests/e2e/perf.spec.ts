/**
 * TASKS 验收 M2 — 拖动时间轴桌面平均帧时长 ≤ 20 ms (DESIGN ≥ 50 fps desktop).
 * Sample with requestAnimationFrame + performance.now() during a real slider drag.
 * Skip when admin products are absent (same paths as S1/S5). Desktop viewport only.
 */
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const hasProduct =
  existsSync(join(process.cwd(), 'public/data/admin/unit-index.json')) &&
  existsSync(join(process.cwd(), 'public/data/admin/units.pmtiles'));

/** DESIGN / TASKS: desktop average frame duration ≤ 20 ms. Do not loosen. */
const MAX_AVG_FRAME_MS = 20;

const DESKTOP_MIN_WIDTH = 1024;

/** Fail 0- or 1-year jitter; a long scrub toward ~85% of the track must move farther. */
const MIN_YEAR_DELTA = 50;

type FrameSample = {
  n: number;
  mean: number;
  min: number;
  max: number;
  p95: number;
};

function isDesktopProject(testInfo: TestInfo): boolean {
  const name = testInfo.project.name;
  if (/mobile|iphone|ipad|android|narrow|pixel/i.test(name)) return false;
  const use = testInfo.project.use as {
    isMobile?: boolean;
    hasTouch?: boolean;
    viewport?: { width?: number };
  };
  if (use.isMobile) return false;
  const width = use.viewport?.width ?? 0;
  if (width > 0 && width < DESKTOP_MIN_WIDTH) return false;
  return true;
}

function summarize(frames: number[]): FrameSample {
  const sorted = [...frames].sort((a, b) => a - b);
  const n = sorted.length;
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const mean = n === 0 ? Number.POSITIVE_INFINITY : sum / n;
  const p95 =
    n === 0 ? Number.POSITIVE_INFINITY : sorted[Math.min(n - 1, Math.ceil(n * 0.95) - 1)]!;
  return {
    n,
    mean,
    min: n === 0 ? Number.POSITIVE_INFINITY : sorted[0]!,
    max: n === 0 ? Number.POSITIVE_INFINITY : sorted[n - 1]!,
    p95,
  };
}

function parseYearText(raw: string | null): number | null {
  if (!raw) return null;
  const labeled = raw.match(/(-?\d+)\s*年/);
  if (labeled) return Number(labeled[1]);
  const trimmed = raw.trim();
  if (/^-?\d+$/.test(trimmed)) return Number(trimmed);
  return null;
}

/** Prefer range aria-valuetext, then .year-control-label, then URL t=. */
async function readTimelineYear(page: Page): Promise<number | null> {
  const slider = page.getByTestId('year-control').locator('input[type="range"]');
  const fromAria = parseYearText(await slider.getAttribute('aria-valuetext'));
  if (fromAria != null) return fromAria;
  const fromLabel = parseYearText(await page.locator('.year-control-label').textContent());
  if (fromLabel != null) return fromLabel;
  const t = new URL(page.url()).searchParams.get('t');
  return parseYearText(t);
}

test.describe('E2E timeline drag perf (desktop)', () => {
  test.skip(!hasProduct, 'admin unit-index / units.pmtiles absent');

  test('@m2 拖动时间轴桌面平均帧时长 ≤ 20 ms', async ({ page }, testInfo) => {
    test.skip(
      !isDesktopProject(testInfo),
      'desktop viewport only (skip mobile / narrow / touch projects)',
    );

    await page.goto('/?t=1000');
    await page.getByTestId('map-view').waitFor({ state: 'visible' });
    const slider = page.getByTestId('year-control').locator('input[type="range"]');
    await slider.waitFor({ state: 'visible' });
    const box = await slider.boundingBox();
    expect(box, 'year-control range has no box').toBeTruthy();
    const yearBefore = await readTimelineYear(page);
    expect(yearBefore, 'could not read timeline year before drag').not.toBeNull();

    const min = Number(await slider.getAttribute('min'));
    const max = Number(await slider.getAttribute('max'));
    const value = Number(await slider.inputValue());
    const frac = max > min ? (value - min) / (max - min) : 0;
    const y = box!.y + box!.height / 2;
    // Start on the current thumb so the gesture is a real scrub, not a missed track click.
    const x0 = box!.x + Math.min(Math.max(frac, 0), 1) * box!.width;
    const x1 = box!.x + box!.width * 0.85;

    type PerfApi = {
      start: () => void;
      stop: () => number[];
    };

    await page.evaluate(() => {
      const w = window as unknown as { __chmPerf?: PerfApi; __chmPerfFrames?: number[] };
      w.__chmPerfFrames = [];
      let running = false;
      let last = 0;
      let raf = 0;
      const tick = (now: number) => {
        if (!running) return;
        if (last > 0) w.__chmPerfFrames!.push(now - last);
        last = now;
        raf = requestAnimationFrame(tick);
      };
      w.__chmPerf = {
        start: () => {
          w.__chmPerfFrames = [];
          running = true;
          last = 0;
          raf = requestAnimationFrame(tick);
        },
        stop: () => {
          running = false;
          if (raf) cancelAnimationFrame(raf);
          return w.__chmPerfFrames ?? [];
        },
      };
    });

    await page.evaluate(() => {
      (window as unknown as { __chmPerf: PerfApi }).__chmPerf.start();
    });

    await page.mouse.move(x0, y);
    await page.mouse.down();
    const steps = 40;
    for (let i = 1; i <= steps; i += 1) {
      const x = x0 + ((x1 - x0) * i) / steps;
      await page.mouse.move(x, y, { steps: 1 });
    }
    await page.mouse.up();
    // Let the last in-flight rAF land inside the drag-settling window, then stop.
    await page.waitForTimeout(50);

    const frames = await page.evaluate(() => {
      return (window as unknown as { __chmPerf: PerfApi }).__chmPerf.stop();
    });
    const yearAfter = await readTimelineYear(page);
    expect(yearAfter, 'could not read timeline year after drag').not.toBeNull();
    const yearDelta = Math.abs((yearAfter as number) - (yearBefore as number));

    const stats = summarize(frames);
    const viewport = page.viewportSize();
    const browser = testInfo.project.name;
    const line =
      `timeline-drag perf: browser=${browser} viewport=${viewport?.width ?? '?'}x${viewport?.height ?? '?'} ` +
      `yearBefore=${yearBefore} yearAfter=${yearAfter} yearDelta=${yearDelta} ` +
      `n=${stats.n} mean=${stats.mean.toFixed(3)}ms min=${stats.min.toFixed(3)}ms ` +
      `max=${stats.max.toFixed(3)}ms p95=${stats.p95.toFixed(3)}ms threshold=${MAX_AVG_FRAME_MS}ms`;
    console.log(line);
    await testInfo.attach('timeline-drag-perf', { body: line, contentType: 'text/plain' });

    expect(
      yearDelta,
      `${line} — year did not move by a meaningful amount (need ≥ ${MIN_YEAR_DELTA}; 0- or 1-year jitter is a missed scrub)`,
    ).toBeGreaterThanOrEqual(MIN_YEAR_DELTA);
    expect(stats.n, 'no frames sampled during drag (rAF/performance.now)').toBeGreaterThan(5);
    expect(
      stats.mean,
      `${line} — honest fail if mean > ${MAX_AVG_FRAME_MS} ms; do not loosen`,
    ).toBeLessThanOrEqual(MAX_AVG_FRAME_MS);
  });
});
