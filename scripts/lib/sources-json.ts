import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export interface SourcesRecord {
  file: string;
  sources: Record<string, unknown>[];
  builtAt: string;
  script: string;
  [k: string]: unknown;
}

export function readSourcesRecords(path: string): SourcesRecord[] {
  if (!existsSync(path)) return [];

  let data: unknown;
  try {
    data = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`SOURCES.json 解析失败：${path}（${message}）`, { cause: error });
  }

  if (!Array.isArray(data)) {
    throw new Error(`SOURCES.json 顶层必须是数组：${path}`);
  }

  return data as SourcesRecord[];
}

export function upsertSourcesRecords(path: string, records: SourcesRecord[]): void {
  const result = [...readSourcesRecords(path)];

  for (const record of records) {
    const index = result.findIndex((entry) => entry.file === record.file);
    if (index >= 0) result[index] = record;
    else result.push(record);
  }

  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(result, null, 2)}\n`);
}

export function removeSourcesRecords(path: string, files: string[]): void {
  if (!existsSync(path)) return;

  const remove = new Set(files);
  const result = readSourcesRecords(path).filter((record) => !remove.has(record.file));

  if (result.length === 0) {
    rmSync(path, { force: true });
    return;
  }

  writeFileSync(path, `${JSON.stringify(result, null, 2)}\n`);
}
