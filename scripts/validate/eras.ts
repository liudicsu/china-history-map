import { isMain } from '../lib/cli';
import { reportIssues } from '../lib/issues';
import { loadEraClaims } from '../build/eras-claims';
import { loadContinuityAllow } from '../build/eras-continuity-allow';
import { loadEraOverrides } from '../build/eras-overrides';

export function main(): void {
  const result = loadEraOverrides();
  reportIssues('eras-overrides', result.issues);
  const claims = loadEraClaims();
  reportIssues('eras-claims', claims.issues);
  const continuity = loadContinuityAllow();
  reportIssues('eras-continuity', continuity.issues);
}

if (isMain(import.meta.url)) main();
