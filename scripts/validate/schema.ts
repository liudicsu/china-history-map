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
  'territory-piece': 'TerritoryPiece',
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

const HAND_DRAWN_TRACED_FROM = new Set([
  'naturalearth',
  'hydrosheds',
  'pd-historic-map',
  'dem-hillshade',
  'tan-atlas',
  'chgis',
  'cliopatria',
  'historical-basemaps',
]);

/**
 * Cross-field rules that JSON Schema cannot express cleanly:
 * - a TerritoryPiece with vf === vt and a Regime with start === end need subYear;
 * - the first source of a hand-drawn piece must name an allowed tracedFrom.
 */
function customSchemaIssues(entity: Record<string, unknown>, schemaName: string): Issue[] {
  const issues: Issue[] = [];

  if (schemaName === 'TerritoryPiece') {
    if (
      typeof entity.vf === 'number' &&
      typeof entity.vt === 'number' &&
      entity.vf === entity.vt &&
      entity.subYear !== true
    ) {
      issues.push({
        level: 'error',
        file: '',
        path: '$.subYear',
        message: 'TerritoryPiece schema: vf===vt 时 subYear 必须为 true',
      });
    }

    if (entity.source === 'hand-drawn') {
      const first =
        Array.isArray(entity.sources) && entity.sources.length > 0 ? entity.sources[0] : undefined;
      const tracedFrom =
        typeof first === 'object' && first !== null && !Array.isArray(first)
          ? (first as Record<string, unknown>).tracedFrom
          : undefined;
      if (typeof tracedFrom !== 'string') {
        issues.push({
          level: 'error',
          file: '',
          path: '$.sources[0].tracedFrom',
          message: 'TerritoryPiece schema: hand-drawn piece 的 sources[0].tracedFrom 必填',
        });
      } else if (!HAND_DRAWN_TRACED_FROM.has(tracedFrom)) {
        issues.push({
          level: 'error',
          file: '',
          path: '$.sources[0].tracedFrom',
          message: `TerritoryPiece schema: tracedFrom '${tracedFrom}' 不在允许的底图之内（${[...HAND_DRAWN_TRACED_FROM].join(', ')}）`,
        });
      }
    }
  }

  if (
    schemaName === 'Regime' &&
    typeof entity.start === 'number' &&
    typeof entity.end === 'number' &&
    entity.start === entity.end &&
    entity.subYear !== true
  ) {
    issues.push({
      level: 'error',
      file: '',
      path: '$.subYear',
      message: 'Regime schema: start===end 时 subYear 必须为 true',
    });
  }

  return issues;
}

export function validateEntity(
  entity: Record<string, unknown>,
  schemaName: string = schemaNameForType(entity.type),
): Issue[] {
  const validate = getValidator(schemaName);
  const issues: Issue[] = [];

  if (!validate(entity)) {
    issues.push(
      ...(validate.errors ?? []).map((error) => ({
        level: 'error' as const,
        file: '',
        path: `$${error.instancePath}`,
        message: `${schemaName} schema: ${error.keyword} ${error.message ?? ''}`.trim(),
      })),
    );
  }

  issues.push(...customSchemaIssues(entity, schemaName));
  return issues;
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
