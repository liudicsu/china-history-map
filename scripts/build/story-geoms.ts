/**
 * Bundle data-src/water + data-src/works GeoJSON for story-mode map layers (TR-167).
 * Does not invent geometry; copies existing TR-164/165 features only.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR, isRecord } from '../lib/io';
import { upsertBundleSourcesRecord } from '../lib/sources-json';

export const STORY_GEOMS_BUNDLE = 'public/data/core/story-geoms.json';

type Feat = {
  type: 'Feature';
  properties: Record<string, unknown>;
  geometry: unknown;
};

export function collectStoryGeoms(rootDir: string = ROOT_DIR): Feat[] {
  const out: Feat[] = [];
  for (const dir of ['data-src/water', 'data-src/works']) {
    const abs = join(rootDir, dir);
    if (!existsSync(abs)) continue;
    for (const name of readdirSync(abs).sort()) {
      if (extname(name).toLowerCase() !== '.geojson') continue;
      const doc = JSON.parse(readFileSync(join(abs, name), 'utf8')) as {
        features?: unknown[];
      };
      for (const raw of doc.features ?? []) {
        if (!isRecord(raw) || raw.type !== 'Feature' || !isRecord(raw.properties)) continue;
        const id = raw.properties.id;
        if (typeof id !== 'string' || id.length === 0) continue;
        out.push({
          type: 'Feature',
          properties: { ...raw.properties },
          geometry: raw.geometry,
        });
      }
    }
  }
  return out;
}

export function runStoryGeomsBuild(rootDir: string = ROOT_DIR): void {
  const features = collectStoryGeoms(rootDir);
  const out = join(rootDir, STORY_GEOMS_BUNDLE);
  mkdirSync(dirname(out), { recursive: true });
  const bundle = { type: 'FeatureCollection', features };
  writeFileSync(out, `${JSON.stringify(bundle, null, 2)}\n`, 'utf8');
  upsertBundleSourcesRecord(
    join(dirname(out), 'SOURCES.json'),
    'core/story-geoms.json',
    bundle,
    'scripts/build/story-geoms.ts',
  );
  console.log(`story-geoms: wrote ${features.length} → ${STORY_GEOMS_BUNDLE}`);
}

if (isMain(import.meta.url)) {
  runStoryGeomsBuild();
}
