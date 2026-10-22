import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT_DIR } from '../../scripts/lib/io';
import {
  EXPECTED_POINT_COUNTS,
  SECTION_MARKERS,
  checkBaselines,
  checkDeclarationTexts,
  extractDMPairs,
  htmlToText,
  loadBaselines,
  missingBasePoints,
  parseDM,
  type BaselineDeclaration,
  type BaselinesFile,
} from '../../scripts/lib/baselines';

function load(): BaselinesFile {
  const { data, issues } = loadBaselines();
  expect(issues).toEqual([]);
  return data as BaselinesFile;
}

const clone = (d: BaselinesFile): BaselinesFile => structuredClone(d);

function snapshotSection(decl: BaselineDeclaration, groupIndex: number): string[] {
  const group = decl.groups[groupIndex];
  const markers = SECTION_MARKERS[`${decl.id}/${group.id}`];
  expect(markers).toBeDefined();
  const text = htmlToText(readFileSync(join(ROOT_DIR, decl.snapshot!), 'utf8'));
  const start = text.indexOf(markers.snapshot[0]);
  const end = text.indexOf(markers.snapshot[1], start + markers.snapshot[0].length);
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  return extractDMPairs(text.slice(start, end));
}

describe('baselines gate', () => {
  it('@m1 the transcribed table passes and matches the declaration point counts', () => {
    const data = load();
    expect(checkBaselines(data)).toEqual([]);
    const counts = Object.fromEntries(
      data.declarations.flatMap((d) => d.groups.map((g) => [`${d.id}/${g.id}`, g.points.length])),
    );
    expect(counts).toEqual(EXPECTED_POINT_COUNTS);
    expect(EXPECTED_POINT_COUNTS['prc-2024-huangyan-baselines/huangyan']).toBe(15);
  });

  it('@m1 parses 度分 notation', () => {
    expect(parseDM('北纬25°44.1′')).toBeCloseTo(25.735, 6);
    expect(parseDM('东经123°27.5′')).toBeCloseTo(123.458333, 6);
    expect(parseDM('北纬25°64.1′')).toBeNull();
  });

  it('@m1 rejects a dropped point', () => {
    const data = clone(load());
    data.declarations[1].groups[0].points.pop();
    data.declarations[1].groups[0].pointCount -= 1;
    expect(checkBaselines(data).some((i) => i.message.includes('原文为 12'))).toBe(true);
  });

  it('@m1 rejects decimal degrees that drift from the original 度分', () => {
    const data = clone(load());
    data.declarations[0].groups[1].points[0].lat += 0.01;
    expect(checkBaselines(data).some((i) => i.path.endsWith('.lat'))).toBe(true);
  });

  it('@m1 rejects coordinates on an unverified feature (Yongxing / Zengmu)', () => {
    const data = clone(load());
    const yongxing = data.features.find((f) => f.id === 'yongxing-dao');
    expect(yongxing?.verified).toBe(false);
    Object.assign(yongxing!, { lat: 16.8, lon: 112.3 });
    expect(checkBaselines(data).some((i) => i.message.includes('未核实，不得填坐标'))).toBe(true);
  });

  it('@m1 rejects coordinates for a pending declaration', () => {
    const data = clone(load());
    const pending: BaselineDeclaration = {
      id: 'x-pending',
      title: 't',
      date: '2026-01-01',
      url: 'https://www.mfa.gov.cn/x',
      sha256: '0'.repeat(64),
      status: 'pending',
      groups: [structuredClone(data.declarations[1].groups[1])],
    };
    data.declarations.push(pending);
    expect(checkBaselines(data).some((i) => i.message.includes('pending'))).toBe(true);
  });

  it('@m1 island polygons must contain all their base points within 50 m', () => {
    const chiwei = load().declarations[1].groups[1];
    const ring = chiwei.points.map((p) => [p.lon, p.lat] as [number, number]);
    expect(missingBasePoints([ring], chiwei)).toEqual([]);
    const shifted = ring.map(([x, y]) => [x + 0.01, y] as [number, number]);
    expect(missingBasePoints([shifted], chiwei).length).toBeGreaterThan(0);
  });

  it('@m1 archived snapshots and UN deposit texts match the YAML', () => {
    expect(checkDeclarationTexts(load())).toEqual([]);
  });

  it('@m1 Huangyan has 15 closed points and starts where the snapshot starts', () => {
    const data = load();
    const decl = data.declarations.find((d) => d.id === 'prc-2024-huangyan-baselines');
    expect(decl).toBeDefined();
    const group = decl!.groups[0];
    expect(group.id).toBe('huangyan');
    expect(group.points).toHaveLength(15);
    expect(group.closed).toBe(true);

    const pairs = snapshotSection(decl!, 0);
    const first = group.points[0];
    expect(`${first.latDM} ${first.lonDM}`).toBe(pairs[0]);
  });

  it('@m1 detects a YAML coordinate that drifted from snapshot and deposit text', () => {
    const data = clone(load());
    const decl = data.declarations.find((d) => d.id === 'prc-2024-huangyan-baselines')!;
    const point = decl.groups[0].points[0];
    const before = Number(/\.(\d)′$/.exec(point.latDM)![1]);
    const after = (before + 1) % 10;
    point.latDM = point.latDM.replace(/\.\d(′)$/, `.${after}$1`);
    point.lat = Number((point.lat + (after - before) / 600).toFixed(6));

    const issues = checkDeclarationTexts(data);
    expect(issues.some((i) => i.message.includes('快照'))).toBe(true);
    expect(issues.some((i) => i.message.includes('交存文本'))).toBe(true);
  });

  it('@m1 rejects snapshot bytes that no longer match the recorded sha256', () => {
    const data = load();
    const snapshot = data.declarations[0].snapshot!;
    const issues = checkDeclarationTexts(data, ROOT_DIR, (path) =>
      path === snapshot
        ? Buffer.from('<html><body>changed</body></html>')
        : readFileSync(join(ROOT_DIR, path)),
    );
    expect(issues.some((i) => i.message.includes('快照 sha256'))).toBe(true);
  });

  it('@m1 commits every UN deposit PDF and pins it to crossCheck.sha256', () => {
    const data = load();
    for (const decl of data.declarations) {
      if (decl.status === 'pending') continue;
      const pdf = decl.crossCheck?.pdf;
      expect(pdf, decl.id).toMatch(/^data-src\/basemap\/declarations\/.+\.un\.pdf$/);
      const bytes = readFileSync(join(ROOT_DIR, pdf!));
      expect(bytes.subarray(0, 5).toString('latin1'), decl.id).toBe('%PDF-');
      expect(createHash('sha256').update(bytes).digest('hex'), decl.id).toBe(
        decl.crossCheck!.sha256,
      );
    }
  });

  it('@m1 rejects a UN deposit PDF whose bytes no longer match the recorded sha256', () => {
    const data = load();
    const decl = data.declarations.find((d) => d.id === 'prc-2024-huangyan-baselines')!;
    const pdf = decl.crossCheck!.pdf!;
    const issues = checkDeclarationTexts(data, ROOT_DIR, (path) =>
      path === pdf ? Buffer.from('%PDF-1.4 changed') : readFileSync(join(ROOT_DIR, path)),
    );
    expect(issues.some((i) => i.message.includes('交存 PDF sha256'))).toBe(true);
  });

  it('@m1 rejects a non-pending declaration without a committed UN deposit PDF', () => {
    const data = clone(load());
    delete data.declarations[1].crossCheck!.pdf;
    const issues = checkDeclarationTexts(data);
    expect(issues.some((i) => i.path.endsWith('.crossCheck.pdf'))).toBe(true);
  });

  it('@m1 hand transcriptions record the independent visual + tesseract re-check', () => {
    for (const name of ['prc-2012-diaoyu-baselines', 'prc-2024-huangyan-baselines']) {
      const text = readFileSync(
        join(ROOT_DIR, 'data-src/basemap/declarations', `${name}.un.txt`),
        'utf8',
      );
      expect(text, name).toContain('# 2026-10-22 独立逐行看图复核 + tesseract 交叉，0 处不符');
    }
  });

  it('@m1 normalizes all 度分 variants used by the declarations', () => {
    expect(extractDMPairs('北纬16。01．5’ 东经112°31．8’')).toEqual([
      '北纬16°01.5′ 东经112°31.8′',
    ]);
    expect(extractDMPairs('北纬15°08.1´ 东经117°50.9´')).toEqual([
      '北纬15°08.1′ 东经117°50.9′',
    ]);
    expect(extractDMPairs("16° 40.5' N                 112° 44.2' E")).toEqual([
      '北纬16°40.5′ 东经112°44.2′',
    ]);
  });

  it('@m1 keeps the online verifier opt-in and out of validate scripts', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT_DIR, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(pkg.scripts['baselines:verify']).toBe('tsx scripts/verify/baselines-online.ts');
    expect(pkg.scripts.check).not.toContain('baselines:verify');

    const validateDir = join(ROOT_DIR, 'scripts', 'validate');
    for (const name of readdirSync(validateDir).filter((file) => file.endsWith('.ts'))) {
      const source = readFileSync(join(validateDir, name), 'utf8');
      expect(source, name).not.toContain('fetch(');
      expect(source, name).not.toContain('scripts/verify');
    }
  });
});
