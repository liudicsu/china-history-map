/**
 * TR-176 / TASKS 4.5：战役 Campaign（type: event）。
 * data-src/campaigns/*.yaml → public/data/core/campaigns.json
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv, { type AnySchema, type ValidateFunction } from 'ajv';
import { parse as parseYaml } from 'yaml';
import { ROOT_DIR } from './io';
import type { Issue } from './issues';

export const CAMPAIGNS_DIR = 'data-src/campaigns';
export const CAMPAIGNS_BUNDLE = 'public/data/core/campaigns.json';

const SCHEMA_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'schema',
  'Campaign.schema.json',
);

export const MVP_CAMPAIGN_IDS = [
  'event:chanyuan-1004',
  'event:haoshuichuan-1041',
  'event:jingkang-1126',
  'event:fuping-1130',
  'event:yancheng-1140',
  'event:caishi-1161',
  'event:diaoyucheng-1259',
  'event:xiangfan-1267',
  'event:yashan-1279',
] as const;

export type CampaignEntity = Record<string, unknown> & {
  id: string;
  type: 'event';
  kind: string;
  name: string;
  sides: { regime: string; commander?: string; strength?: unknown }[];
  steps: { t: unknown; side: number; action: string; geom?: unknown }[];
  tags?: string[];
};

let campaignValidator: ValidateFunction | null = null;

function getCampaignValidator(): ValidateFunction {
  if (campaignValidator) return campaignValidator;
  const ajv = new Ajv({ allErrors: true, strict: false });
  const schema = JSON.parse(readFileSync(SCHEMA_PATH, 'utf8')) as AnySchema;
  campaignValidator = ajv.compile(schema);
  return campaignValidator;
}

function schemaIssues(entity: Record<string, unknown>, file: string): Issue[] {
  const validate = getCampaignValidator();
  const ok = validate(entity);
  if (ok) return [];
  return (validate.errors ?? []).map((err) => ({
    level: 'error' as const,
    file,
    path: err.instancePath || err.schemaPath || '$',
    message: `Campaign.schema.json：${err.message ?? 'invalid'} (${err.instancePath || '/'})`,
  }));
}

export function loadCampaigns(rootDir: string = ROOT_DIR): {
  campaigns: CampaignEntity[];
  issues: Issue[];
} {
  const dir = join(rootDir, CAMPAIGNS_DIR);
  const issues: Issue[] = [];
  const campaigns: CampaignEntity[] = [];
  let names: string[];
  try {
    names = readdirSync(dir).filter((n) => n.endsWith('.yaml') || n.endsWith('.yml'));
  } catch {
    issues.push({
      level: 'error',
      file: CAMPAIGNS_DIR,
      path: '$',
      message: 'campaigns directory missing',
    });
    return { campaigns, issues };
  }
  for (const name of names.sort()) {
    const file = join(dir, name);
    const rel = `${CAMPAIGNS_DIR}/${name}`;
    let parsed: unknown;
    try {
      parsed = parseYaml(readFileSync(file, 'utf8'));
    } catch (error: unknown) {
      issues.push({
        level: 'error',
        file: rel,
        path: '$',
        message: `YAML parse error: ${error instanceof Error ? error.message : error}`,
      });
      continue;
    }
    if (!parsed || typeof parsed !== 'object') {
      issues.push({ level: 'error', file: rel, path: '$', message: 'expected object' });
      continue;
    }
    const entity = parsed as Record<string, unknown>;
    issues.push(...schemaIssues(entity, rel));
    if (entity.type !== 'event') {
      issues.push({
        level: 'error',
        file: rel,
        path: '$.type',
        message: 'Campaign.type must be event',
      });
    }
    campaigns.push(entity as CampaignEntity);
  }
  campaigns.sort((a, b) => a.id.localeCompare(b.id));

  const ids = new Set(campaigns.map((c) => c.id));
  for (const id of MVP_CAMPAIGN_IDS) {
    if (!ids.has(id)) {
      issues.push({
        level: 'error',
        file: CAMPAIGNS_DIR,
        path: '$',
        message: `missing MVP campaign ${id}`,
      });
    }
  }
  return { campaigns, issues };
}

export function buildCampaignsBundle(campaigns: CampaignEntity[]): {
  generatedBy: string;
  campaigns: CampaignEntity[];
} {
  return { generatedBy: 'scripts/build/campaigns.ts', campaigns };
}

/** Lesson id from tags like `lesson:chanyuan-1004`. */
export function lessonIdFromCampaign(c: CampaignEntity): string | null {
  for (const tag of c.tags ?? []) {
    if (typeof tag === 'string' && tag.startsWith('lesson:')) return tag.slice('lesson:'.length);
  }
  return null;
}

export function hasAnyStepGeom(c: CampaignEntity): boolean {
  return (c.steps ?? []).some((s) => s.geom != null);
}

export function strengthLabel(side: { strength?: unknown }): string {
  if (!side.strength) return '暂无可靠数据';
  return '有出处区间';
}
