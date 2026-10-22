/**
 * Generate frozen JSON Schemas from schema/types.ts.
 *
 * @see docs/TASKS_FOR_OPENCODE.md §0.6
 */

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGenerator } from 'ts-json-schema-generator';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outputDir = resolve(root, 'schema');

const TYPES = [
  'EntityBase',
  'SourceRef',
  'Claim',
  'HistDate',
  'UnitVersion',
  'UnitChange',
  'LineageCluster',
  'CountyYearSegment',
  'Regime',
  'TerritoryPiece',
  'EraEventDates',
  'HandPieceClip',
  'WikisourceLocator',
  'Ruler',
  'EraSpan',
  'EraYear',
  'MonthRow',
  'YearLabel',
  'WaterPhase',
  'Work',
  'WallSegment',
  'WallStructure',
  'Pass',
  'MilUnit',
  'Campaign',
  'RouteNode',
  'RouteEdge',
  'SpeedRule',
  'Observation',
  'UnitConv',
  'PricePoint',
  'ExchangeRate',
  'Currency',
  'SourcesRecord',
  'SourcesJson',
] as const;

const CRITICAL = new Set<string>(['EntityBase', 'SourceRef', 'Regime', 'SourcesJson']);

async function main(): Promise<void> {
  await mkdir(outputDir, { recursive: true });

  const generator = createGenerator({
    path: resolve(root, 'schema/types.ts'),
    tsconfig: resolve(root, 'tsconfig.json'),
    type: [...TYPES],
    skipTypeCheck: true,
    expose: 'export',
  });

  const failed: string[] = [];

  for (const name of TYPES) {
    const target = resolve(outputDir, `${name}.schema.json`);
    try {
      const schema = generator.createSchema(name);
      const json = `${JSON.stringify(schema, null, 2)}\n`;
      await writeFile(target, json, 'utf8');
      console.log(`wrote ${target}`);
    } catch (error) {
      failed.push(name);
      console.error(`failed to generate ${name}:`);
      console.error(error);
    }
  }

  const criticalFailed = failed.filter((name) => CRITICAL.has(name));
  if (criticalFailed.length > 0) {
    console.error(`critical schema generation failed: ${criticalFailed.join(', ')}`);
    process.exitCode = 1;
  }
}

await main();
