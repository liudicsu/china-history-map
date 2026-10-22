/**
 * Entity JSON Schema gate, TASKS §0.3.
 *
 * Every content entity must validate against the generated schema for its type.
 * Schemas always live in this repository, even when VALIDATE_ROOT points
 * elsewhere.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv, { type AnySchema, type ValidateFunction } from 'ajv';
import { isMain } from '../lib/cli';
import { collectContentEntitiesWithIssues } from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';

const REPO_DIR = resolveRepoDir();
const SCHEMA_DIR = join(REPO_DIR, 'schema');

const SCHEMA_BY_TYPE: Record<string, string> = {
  regime: 'Regime',
  unit: 'UnitVersion',
  water: 'WaterPhase',
  work: 'Work',
  wall: 'WallSegment',
  'wall-structure': 'WallStructure',
  pass: 'Pass',
  event: 'Campaign',
  mil: 'MilUnit',
};

function resolveRepoDir(): string {
  return join(dirname(fileURLToPath(import.meta.url)), '..', '..');
}

const ajv = new Ajv({ allErrors: true, strict: false });
const validators = new Map<string, ValidateFunction>();

function getValidator(schemaName: string): ValidateFunction {
  const cached = validators.get(schemaName);
  if (cached) return cached;

  const schemaPath = join(SCHEMA_DIR, `${schemaName}.schema.json`);
  const schema = JSON.parse(readFileSync(schemaPath, 'utf8')) as AnySchema;
  const validate = ajv.compile(schema);
  validators.set(schemaName, validate);
  return validate;
}

export function schemaNameForType(type: unknown): string {
  return (typeof type === 'string' ? SCHEMA_BY_TYPE[type] : undefined) ?? 'EntityBase';
}

export function validateEntity(
  entity: Record<string, unknown>,
  schemaName: string = schemaNameForType(entity.type),
): Issue[] {
  const validate = getValidator(schemaName);
  if (validate(entity)) return [];

  return (validate.errors ?? []).map((error) => ({
    level: 'error',
    file: '',
    path: `$${error.instancePath}`,
    message: `${schemaName} schema: ${error.keyword} ${error.message ?? ''}`.trim(),
  }));
}

export function main(): void {
  const { entities, issues } = collectContentEntitiesWithIssues();
  issues.push(
    ...entities.flatMap(({ entity, file, path }) =>
      validateEntity(entity).map((issue) => ({
        ...issue,
        file,
        path: `${path}${issue.path.slice(1)}`,
      })),
    ),
  );

  reportIssues('schema', issues);
}

if (isMain(import.meta.url)) main();
