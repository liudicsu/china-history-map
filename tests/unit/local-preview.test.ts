import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PREVIEW_ARTIFACTS,
  parsePreviewOptions,
  previewArtifactIssues,
  runLocalPreview,
  type PreviewServices,
} from '../../scripts/local-preview';
import { BASEMAP_PMTILES_PATH } from '../../src/map/style';
import { TERRITORY_INDEX_PATH, TERRITORY_PMTILES_PATH } from '../../src/map/territory';

let root = '';
const options = { port: 4189, outDir: 'dist' };
function fixture() {
  for (const { path } of PREVIEW_ARTIFACTS) {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    // Explicit unit fixtures, not usable geometry archives; actual fast-path uses verified caches.
    const content = path.endsWith('lessons.json')
      ? JSON.stringify({ lessons: [{ id: 'fixture' }] })
      : path.endsWith('territory-hand.json')
        ? JSON.stringify({ schema: 'territory-hand/1' })
        : path.endsWith('.json')
          ? '{}'
          : 'nonempty-unit-fixture';
    writeFileSync(file, content);
  }
}
function services(code = 0) {
  return {
    run: vi.fn<PreviewServices['run']>(() => code),
    log: vi.fn<PreviewServices['log']>(),
    error: vi.fn(),
  };
}
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'chm-local-preview-'));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('TR108 cached data preview', () => {
  it('requires exactly current browser loader artifacts, including lessons; optional clipping is not required', () => {
    expect(PREVIEW_ARTIFACTS.map((item) => item.path)).toEqual([
      `public/${BASEMAP_PMTILES_PATH}`,
      `public/${TERRITORY_PMTILES_PATH}`,
      `public/${TERRITORY_INDEX_PATH}`,
      'public/data/core/lessons.json',
    ]);
    expect(readFileSync('src/learn/load.ts', 'utf8')).toContain("'data/core/lessons.json'");
  });
  it('lists all missing paths and builder commands; never starts any child command', () => {
    const io = services();
    expect(runLocalPreview(root, options, io)).toBe(1);
    expect(io.run).not.toHaveBeenCalled();
    const error = io.error.mock.calls.flat().join('\n');
    for (const { path, builder } of PREVIEW_ARTIFACTS) {
      expect(error).toContain(path);
      expect(error).toContain(`--only=${builder}`);
    }
    expect(error).toContain('npm run data:fetch');
  });
  it.each(PREVIEW_ARTIFACTS)('refuses missing $path before frontend build', ({ path }) => {
    fixture();
    rmSync(join(root, path));
    const io = services();
    expect(runLocalPreview(root, options, io)).toBe(1);
    expect(io.run).not.toHaveBeenCalled();
    expect(io.error.mock.calls[0][0]).toContain(path);
  });
  it('refuses zero-byte archive and a directory masquerading as an artifact', () => {
    fixture();
    const a = join(root, PREVIEW_ARTIFACTS[0].path);
    const b = join(root, PREVIEW_ARTIFACTS[1].path);
    writeFileSync(a, '');
    rmSync(b);
    mkdirSync(b);
    expect(previewArtifactIssues(root)).toHaveLength(2);
  });
  it.each(['{', 'null', '[]', '{}', '{"lessons":[]}', '{"lessons":null}'])(
    'refuses missing/invalid lesson bundle %s instead of an empty menu',
    (content) => {
      fixture();
      writeFileSync(join(root, 'public/data/core/lessons.json'), content);
      const io = services();
      expect(runLocalPreview(root, options, io)).toBe(1);
      expect(io.run).not.toHaveBeenCalled();
      expect(io.error.mock.calls[0][0]).toContain('public/data/core/lessons.json');
    },
  );
  it('refuses incompatible territory schema', () => {
    fixture();
    writeFileSync(join(root, 'public/data/core/territory-hand.json'), '{}');
    expect(previewArtifactIssues(root).join('\n')).toContain('territory-hand/1');
  });
  it('allows only frontend Vite build then local strict-port preview; no raw cache needed', () => {
    fixture();
    const io = services();
    expect(runLocalPreview(root, options, io)).toBe(0);
    expect(io.error).not.toHaveBeenCalled();
    expect(io.run.mock.calls.map(([command]) => command)).toEqual([
      { phase: 'build', args: ['build', '--outDir', join(root, 'dist')] },
      {
        phase: 'preview',
        args: [
          'preview',
          '--outDir',
          join(root, 'dist'),
          '--host',
          '127.0.0.1',
          '--port',
          '4189',
          '--strictPort',
        ],
      },
    ]);
  });
  it('stops on frontend build failure, never starts the server', () => {
    fixture();
    const io = services(7);
    expect(runLocalPreview(root, options, io)).toBe(7);
    expect(io.run).toHaveBeenCalledTimes(1);
  });
  it('propagates strict-port/server failure', () => {
    fixture();
    const io = services();
    io.run.mockReturnValueOnce(0).mockReturnValueOnce(8);
    expect(runLocalPreview(root, options, io)).toBe(8);
  });
  it('parses defaults and explicit local port/output', () => {
    expect(parsePreviewOptions([])).toEqual({ port: 4173, outDir: 'dist' });
    expect(parsePreviewOptions(['--port', '4189', '--outDir', '/scratch/dist'])).toEqual({
      port: 4189,
      outDir: '/scratch/dist',
    });
  });
  it.each([
    ['--fetch'],
    ['--port'],
    ['--port', '0'],
    ['--port', '65536'],
    ['--port', '3.5'],
    ['--port', 'abc'],
    ['--host', '0.0.0.0'],
    ['--outDir'],
  ])('rejects unsupported or malformed options %j', (...args) => {
    expect(() => parsePreviewOptions(args)).toThrow();
  });
});
