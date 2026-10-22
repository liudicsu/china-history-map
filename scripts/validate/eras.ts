import { isMain } from '../lib/cli';
import { reportIssues } from '../lib/issues';
import { loadEraOverrides } from '../build/eras-overrides';

export function main(): void {
  const result = loadEraOverrides();
  reportIssues('eras-overrides', result.issues);
}

if (isMain(import.meta.url)) main();
