import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkBuildImports } from '../../scripts/validate/licenses';

const here = import.meta.dirname;
const repo = resolve(here, '../..');
const buildDir = join(repo, 'scripts', 'build');
const entry = join(buildDir, 'regimes.ts');

const ALLOWED_CLIP_LITERAL = 'admin/hand-piece-clip.json';
const FORBIDDEN = /public\/data\/(admin|eras|osm)|data-raw|['"`]admin['"`]|(?<![\w-])admin[\\/]/;

function stripAllowed(text: string): string {
  return text.split(ALLOWED_CLIP_LITERAL).join('');
}

function violationsIn(text: string): string[] {
  const stripped = stripAllowed(text);
  return FORBIDDEN.test(stripped) ? [stripped] : [];
}

function relativeSpecifiers(text: string): string[] {
  const specifiers = new Set<string>();
  const patterns = [
    /\bfrom\s+['"](\.[^'"]+)['"]/g,
    /\bimport\s+['"](\.[^'"]+)['"]/g,
    /\bimport\s*\(\s*['"](\.[^'"]+)['"]\s*\)/g,
    /\bexport\s+[^;]*?\bfrom\s+['"](\.[^'"]+)['"]/g,
  ];
  for (const pattern of patterns) {
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
      if (match[1]) specifiers.add(match[1]);
    }
  }
  return [...specifiers];
}

function resolveModule(fromFile: string, specifier: string): string | undefined {
  const base = resolve(dirname(fromFile), specifier);
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.mts`,
    `${base}.cts`,
    join(base, 'index.ts'),
  ];
  return candidates.find((candidate) => existsSync(candidate) && candidate.endsWith('.ts'));
}

function scanModule(file: string, seen = new Set<string>()): string[] {
  const resolved = resolve(file);
  if (seen.has(resolved)) return [];
  seen.add(resolved);

  const text = readFileSync(resolved, 'utf8');
  const violations = violationsIn(text);
  for (const specifier of relativeSpecifiers(text)) {
    const target = resolveModule(resolved, specifier);
    if (!target) continue;
    violations.push(...scanModule(target, seen));
  }
  return violations;
}

describe('@m1 regimes build imports gate', () => {
  it('@m1 passes checkBuildImports for the real build graph', () => {
    const issues = checkBuildImports(buildDir);
    const regimesIssues = issues.filter(
      (issue) => issue.file === 'regimes.ts' || issue.message.includes('regimes.ts'),
    );
    expect(regimesIssues).toEqual([]);
  });

  it('@m1 reads no admin/eras/osm/data-raw paths from the regimes build graph', () => {
    expect(scanModule(entry)).toEqual([]);
  });

  it('@m1 detects a forbidden admin read in an in-memory source', () => {
    const source = "const text = readFileSync(join(root, 'public/data/admin/x.json'));";
    expect(violationsIn(source)).toHaveLength(1);

    for (const form of [
      "readFileSync(join(root, 'admin', 'x.json'))",
      "readFileSync(join(root, 'admin/x.json'))",
      'readFileSync(`${root}/admin/x.json`)',
      'readFileSync(root + "/admin/x.json")',
      "readFileSync(join(root, 'public', 'data', 'admin'))",
    ]) {
      expect(violationsIn(`const x = ${form};`).length, form).toBe(1);
    }
    expect(violationsIn("join(root, 'admin/hand-piece-clip.json')")).toHaveLength(0);
  });
});
