import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { isRecord } from './io';

export interface SourcesRecord {
  file: string;
  sources: Record<string, unknown>[];
  builtAt: string;
  script: string;
  [k: string]: unknown;
}

const REGISTRY_FIELDS = ['id', 'license', 'kind', 'url', 'version', 'sha256'] as const;

/**
 * Recursively collect every entity source referenced inside a built JSON bundle,
 * deduplicated by `id` while preserving first-seen order and non-empty registry fields.
 */
export function collectSourcesFromData(value: unknown): Record<string, unknown>[] {
  const byId = new Map<string, Record<string, unknown>>();

  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (!isRecord(node)) return;

    if (Array.isArray(node.sources)) {
      for (const entry of node.sources) {
        if (!isRecord(entry)) continue;
        const id = typeof entry.id === 'string' ? entry.id.trim() : '';
        if (!id) continue;

        const existing = byId.get(id);
        if (!existing) {
          const picked: Record<string, unknown> = { id };
          for (const field of REGISTRY_FIELDS) {
            if (field === 'id') continue;
            const val = entry[field];
            if (typeof val === 'string' && val.trim().length > 0) {
              picked[field] = val;
            }
          }
          byId.set(id, picked);
        } else {
          for (const field of REGISTRY_FIELDS) {
            if (field === 'id' || existing[field] !== undefined) continue;
            const val = entry[field];
            if (typeof val === 'string' && val.trim().length > 0) {
              existing[field] = val;
            }
          }
        }
      }
    }

    for (const [key, child] of Object.entries(node)) {
      if (key === 'sources') continue;
      visit(child);
    }
  };

  visit(value);
  return [...byId.values()];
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

export function upsertBundleSourcesRecord(
  sourcesJsonPath: string,
  file: string,
  data: unknown,
  script: string,
): Record<string, unknown>[] {
  const sources = collectSourcesFromData(data);
  upsertSourcesRecords(sourcesJsonPath, [
    {
      file,
      sources,
      builtAt: new Date().toISOString(),
      script,
    },
  ]);
  return sources;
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
