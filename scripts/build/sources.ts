/**
 * TR-201：从已构建的 public/data/core/*.json 收集实体来源并同步登记到
 * public/data/core/SOURCES.json（保留各文件既有 url/version/sha256 等元数据，
 * 绝不伪造任何来源或覆盖二进制 sidecar 登记）。
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import {
  collectSourcesFromData,
  readSourcesRecords,
  upsertSourcesRecords,
  type SourcesRecord,
} from '../lib/sources-json';

const CORE_DIR_REL = 'public/data/core';

export interface SyncCoreSourcesSummary {
  scannedFiles: number;
  updatedFiles: string[];
  totalRegisteredSources: number;
}

function mergeSourceEntries(
  existing: Record<string, unknown>[],
  discovered: Record<string, unknown>[],
): { merged: Record<string, unknown>[]; changed: boolean } {
  const byId = new Map<string, Record<string, unknown>>();
  const orderedIds: string[] = [];

  for (const entry of existing) {
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    if (!id) continue;
    if (!byId.has(id)) {
      byId.set(id, { ...entry });
      orderedIds.push(id);
    }
  }

  let changed = false;
  for (const entry of discovered) {
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    if (!id) continue;
    const prev = byId.get(id);
    if (!prev) {
      byId.set(id, { ...entry });
      orderedIds.push(id);
      changed = true;
    } else {
      for (const [k, v] of Object.entries(entry)) {
        if (prev[k] === undefined && v !== undefined) {
          prev[k] = v;
          changed = true;
        }
      }
    }
  }

  return {
    merged: orderedIds.map((id) => byId.get(id)!),
    changed,
  };
}

export function runCoreSourcesSync(rootDir: string = ROOT_DIR): SyncCoreSourcesSummary {
  const coreDir = join(rootDir, CORE_DIR_REL);
  if (!existsSync(coreDir)) {
    return { scannedFiles: 0, updatedFiles: [], totalRegisteredSources: 0 };
  }

  const sourcesPath = join(coreDir, 'SOURCES.json');
  const existingRecords = readSourcesRecords(sourcesPath);
  const byFile = new Map<string, SourcesRecord>(
    existingRecords.map((record) => [record.file, record]),
  );

  const jsonFiles = readdirSync(coreDir)
    .filter((name) => {
      const lower = name.toLowerCase();
      if (!lower.endsWith('.json') && !lower.endsWith('.geojson')) return false;
      if (name === 'SOURCES.json' || lower.endsWith('.sources.json')) return false;
      return true;
    })
    .sort((a, b) => a.localeCompare(b));

  const updates: SourcesRecord[] = [];
  for (const name of jsonFiles) {
    const absPath = join(coreDir, name); // licenses-allow-dynamic-pkg: scans fixed public/data/core directory only (TR-201)
    let data: unknown;
    try {
      data = JSON.parse(readFileSync(absPath, 'utf8'));
    } catch {
      continue;
    }

    const discovered = collectSourcesFromData(data);
    if (discovered.length === 0) continue;

    const fileKey = `core/${name}`;
    const prev = byFile.get(fileKey);
    if (!prev) {
      updates.push({
        file: fileKey,
        sources: discovered,
        builtAt: new Date().toISOString(),
        script: 'scripts/build/sources.ts',
      });
      continue;
    }

    const { merged, changed } = mergeSourceEntries(prev.sources, discovered);
    if (changed) {
      updates.push({
        ...prev,
        sources: merged,
        builtAt: new Date().toISOString(),
      });
    }
  }

  if (updates.length > 0) {
    upsertSourcesRecords(sourcesPath, updates);
  }

  const finalRecords = readSourcesRecords(sourcesPath);
  const uniqueIds = new Set<string>();
  for (const record of finalRecords) {
    for (const source of record.sources) {
      if (typeof source.id === 'string' && source.id.trim().length > 0) {
        uniqueIds.add(source.id.trim());
      }
    }
  }

  console.log(
    `sources: scanned ${jsonFiles.length} core file(s), updated ${updates.length}, total unique registered sources=${uniqueIds.size}`,
  );
  return {
    scannedFiles: jsonFiles.length,
    updatedFiles: updates.map((u) => u.file),
    totalRegisteredSources: uniqueIds.size,
  };
}

if (isMain(import.meta.url)) {
  runCoreSourcesSync();
}
