/**
 * Online re-check of the archived baseline declarations (B3).
 *
 * Fetches the MFA pages and the UN DOALOS deposit files recorded in
 * `data-src/basemap/baselines.yaml`, compares their sha256 with the recorded
 * values and, when a page changed, reports whether the point sequence still
 * matches the YAML. This is deliberately opt-in (`npm run baselines:verify`)
 * and never runs as part of `npm run check`.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  SECTION_MARKERS,
  extractDMPairs,
  htmlToText,
  loadBaselines,
  type BaselineDeclaration,
  type BaselineGroup,
} from '../lib/baselines';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import { reportIssues } from '../lib/issues';

const USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';
const TIMEOUT_MS = 60_000;
const MAX_ATTEMPTS = 3;

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function fetchBytes(url: string): Promise<Buffer> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { 'user-agent': USER_AGENT },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

function expectedPairs(group: BaselineGroup): string[] {
  const pairs = group.points.map((point) => `${point.latDM} ${point.lonDM}`);
  if (group.closed && pairs.length > 0) pairs.push(pairs[0]);
  return pairs;
}

function sectionOf(text: string, markers: [string, string]): string | undefined {
  const [start, end] = markers;
  const startIndex = text.indexOf(start);
  if (startIndex < 0) return undefined;
  if (end === '') return text.slice(startIndex);
  const endIndex = text.indexOf(end, startIndex + start.length);
  if (endIndex < 0) return undefined;
  return text.slice(startIndex, endIndex);
}

function reportCoordinates(decl: BaselineDeclaration, liveText: string): void {
  for (const group of decl.groups ?? []) {
    const markers = SECTION_MARKERS[`${decl.id}/${group.id}`];
    if (!markers) {
      console.log(`  ${group.id}: no section markers for live snapshot`);
      continue;
    }
    const section = sectionOf(liveText, markers.snapshot);
    if (section === undefined) {
      console.log(`  ${group.id}: section markers not found (coordinate status unknown)`);
      continue;
    }
    const expected = expectedPairs(group);
    const actual = extractDMPairs(section);
    const index = expected.findIndex((pair, i) => actual[i] !== pair);
    if (actual.length === expected.length && index < 0) {
      console.log(`  ${group.id}: coordinates unchanged (${actual.length} pairs)`);
      continue;
    }
    if (index >= 0) {
      console.log(
        `  ${group.id}: coordinates CHANGED at point ${index + 1}: expected ${expected[index]}, got ${actual[index] ?? '(missing)'}`,
      );
    } else {
      console.log(
        `  ${group.id}: coordinates CHANGED (count ${actual.length}, expected ${expected.length})`,
      );
    }
  }
}

async function verifyDeclaration(decl: BaselineDeclaration): Promise<boolean> {
  let ok = true;

  try {
    const live = await fetchBytes(decl.url);
    const actual = sha256(live);
    if (actual === decl.sha256) {
      console.log(`ok ${decl.id} page ${actual}`);
    } else {
      ok = false;
      console.log(`CHANGED ${decl.id} page expected ${decl.sha256} got ${actual}`);
      reportCoordinates(decl, htmlToText(live.toString('utf8')));
    }
  } catch (error) {
    ok = false;
    console.log(`FAILED ${decl.id} page ${errorMessage(error)}`);
  }

  if (!decl.crossCheck?.url) {
    ok = false;
    console.log(`FAILED ${decl.id} un missing crossCheck.url`);
    return ok;
  }

  try {
    const live = await fetchBytes(decl.crossCheck.url);
    const actual = sha256(live);
    if (actual === decl.crossCheck.sha256) {
      console.log(`ok ${decl.id} un ${actual}`);
    } else {
      ok = false;
      console.log(
        `CHANGED ${decl.id} un expected ${decl.crossCheck.sha256} got ${actual}`,
      );
    }
    if (!decl.crossCheck.pdf) {
      ok = false;
      console.log(`FAILED ${decl.id} un-pdf missing crossCheck.pdf`);
    } else {
      try {
        const fixture = sha256(readFileSync(join(ROOT_DIR, decl.crossCheck.pdf)));
        if (fixture === actual) {
          console.log(`ok ${decl.id} un-pdf fixture matches live ${fixture}`);
        } else {
          ok = false;
          console.log(`CHANGED ${decl.id} un-pdf fixture ${fixture} live ${actual}`);
        }
      } catch (error) {
        ok = false;
        console.log(`FAILED ${decl.id} un-pdf ${errorMessage(error)}`);
      }
    }
  } catch (error) {
    ok = false;
    console.log(`FAILED ${decl.id} un ${errorMessage(error)}`);
  }

  return ok;
}

export async function main(): Promise<void> {
  const { data, issues } = loadBaselines();
  if (!data) {
    reportIssues('baselines:verify', issues);
    return;
  }

  let ok = issues.length === 0;
  for (const decl of data.declarations) {
    if (decl.status === 'pending') continue;
    if (!(await verifyDeclaration(decl))) ok = false;
  }
  if (!ok) process.exitCode = 1;
}

if (isMain(import.meta.url)) void main();
