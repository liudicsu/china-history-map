import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const tsxCli = require.resolve('tsx/cli');

const validators = readdirSync(here)
  .filter((file) => file.endsWith('.ts') && file !== 'index.ts')
  .sort();

if (validators.length === 0) {
  console.log('no validators registered yet');
  process.exit(0);
}

let failed = false;

for (const file of validators) {
  const result = spawnSync(process.execPath, [tsxCli, join(here, file)], {
    env: process.env,
    stdio: 'inherit',
  });

  const ok = result.status === 0 && !result.error;
  console.log(`${file.replace(/\.ts$/, '')}: ${ok ? 'ok' : 'FAILED'}`);
  if (!ok) failed = true;
}

if (failed) process.exit(1);
