/**
 * TR-176：战役构建。data-src/campaigns/*.yaml → public/data/core/campaigns.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import { reportIssues } from '../lib/issues';
import { upsertBundleSourcesRecord } from '../lib/sources-json';
import { CAMPAIGNS_BUNDLE, buildCampaignsBundle, loadCampaigns } from '../lib/campaigns';

export function runCampaignsBuild(rootDir: string = ROOT_DIR): void {
  const { campaigns, issues } = loadCampaigns(rootDir);
  const errors = issues.filter((item) => item.level === 'error');
  if (errors.length > 0) {
    reportIssues('campaigns-build', issues);
    throw new Error('campaigns: 校验未通过，未写出 campaigns.json');
  }
  if (issues.length > 0) reportIssues('campaigns-build', issues);
  const bundle = buildCampaignsBundle(campaigns);
  const out = join(rootDir, CAMPAIGNS_BUNDLE);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(bundle, null, 2)}\n`, 'utf8');
  upsertBundleSourcesRecord(
    join(dirname(out), 'SOURCES.json'),
    'core/campaigns.json',
    bundle,
    'scripts/build/campaigns.ts',
  );
  console.log(`campaigns: wrote ${bundle.campaigns.length} → ${CAMPAIGNS_BUNDLE}`);
}

if (isMain(import.meta.url)) {
  try {
    runCampaignsBuild();
  } catch (error: unknown) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
