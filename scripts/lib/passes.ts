/**
 * TR-174 / TASKS 4.3：data-src/passes/*.yaml → public/data/core/passes.json
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv, { type AnySchema, type ValidateFunction } from 'ajv';
import { ROOT_DIR, displayPath, isRecord, parseDataFileResult } from './io';
import type { Issue } from './issues';

export const PASSES_DIR = 'data-src/passes';
export const PASSES_BUNDLE = 'public/data/core/passes.json';

const SCHEMA_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'schema',
  'Pass.schema.json',
);

export type PassEntity = Record<string, unknown> & {
  id: string;
  type: 'pass';
  name: string;
};

let passValidator: ValidateFunction | null = null;

function getPassValidator(): ValidateFunction {
  if (passValidator) return passValidator;
  const ajv = new Ajv({ allErrors: true, strict: false });
  const schema = JSON.parse(readFileSync(SCHEMA_PATH, 'utf8')) as AnySchema;
  passValidator = ajv.compile(schema);
  return passValidator;
}

function schemaIssues(entity: Record<string, unknown>, file: string): Issue[] {
  const validate = getPassValidator();
  const ok = validate(entity);
  if (ok) return [];
  return (validate.errors ?? []).map((err) => ({
    level: 'error' as const,
    file,
    path: err.instancePath || err.schemaPath || '$',
    message: `Pass.schema.json：${err.message ?? 'invalid'} (${err.instancePath || '/'})`,
  }));
}

export function loadPasses(rootDir: string = ROOT_DIR): {
  passes: PassEntity[];
  issues: Issue[];
} {
  const dir = join(rootDir, PASSES_DIR);
  const passes: PassEntity[] = [];
  const issues: Issue[] = [];
  let files: string[];
  try {
    files = readdirSync(dir)
      .filter((name) => /\.ya?ml$/i.test(name))
      .sort();
  } catch {
    return { passes, issues };
  }
  for (const name of files) {
    const abs = join(dir, name);
    const file = displayPath(abs, rootDir);
    const parsed = parseDataFileResult(abs, rootDir);
    if (parsed.issue) {
      issues.push(parsed.issue);
      continue;
    }
    if (!isRecord(parsed.data)) {
      issues.push({
        level: 'error',
        file,
        path: '$',
        message: '关隘 YAML 须为对象',
      });
      continue;
    }
    const entity = parsed.data;
    if (entity.type !== 'pass' || typeof entity.id !== 'string') {
      issues.push({
        level: 'error',
        file,
        path: '$',
        message: '关隘实体须有 type: pass 与字符串 id',
      });
      continue;
    }
    if (!/^pass:[a-z0-9-]+$/.test(entity.id)) {
      issues.push({
        level: 'error',
        file,
        path: '$.id',
        message: `关隘 id 须匹配 pass:[a-z0-9-]+，收到 ${entity.id}`,
      });
      continue;
    }
    issues.push(...schemaIssues(entity, file));
    passes.push(entity as PassEntity);
  }
  const ids = new Set<string>();
  for (const pass of passes) {
    if (ids.has(pass.id)) {
      issues.push({
        level: 'error',
        file: PASSES_DIR,
        path: pass.id,
        message: `重复关隘 id ${pass.id}`,
      });
    }
    ids.add(pass.id);
  }
  return { passes, issues };
}

export function buildPassesBundle(passes: PassEntity[]): { passes: PassEntity[] } {
  return {
    passes: [...passes].sort((a, b) => a.id.localeCompare(b.id)),
  };
}
