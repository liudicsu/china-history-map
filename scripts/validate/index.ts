import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const tsxCli = require.resolve('tsx/cli');

// accept-mc.ts is an aggregate runner (npm run accept:mc) that itself invokes the
// validators below; it is not a data validator and must not be run from here.
const aggregateRunners = new Set(['accept-mc.ts']);

const validators = readdirSync(here)
  .filter((file) => file.endsWith('.ts') && file !== 'index.ts' && !aggregateRunners.has(file))
  .sort();

if (validators.length === 0) {
  console.log('no validators registered yet');
  process.exit(0);
}

let failed = false;

for (const file of validators) {
  // M3 TASKS 3.7: review gate requires full coverage and zero fail on the check path.
  // M0 gate tests still spawn scripts/validate/review.ts directly without these flags.
  const extraArgs = file === 'review.ts' ? ['--min-coverage', '1', '--max-fail', '0'] : [];
  const result = spawnSync(process.execPath, [tsxCli, join(here, file), ...extraArgs], {
    env: process.env,
    stdio: 'inherit',
  });

  const ok = result.status === 0 && !result.error;
  console.log(`${file.replace(/\.ts$/, '')}: ${ok ? 'ok' : 'FAILED'}`);
  if (!ok) failed = true;
}

if (failed) process.exit(1);
