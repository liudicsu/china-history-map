import { runErasBuild } from './eras';

const onlyArg = process.argv.find((arg) => arg.startsWith('--only='));
const only = onlyArg?.slice('--only='.length);

async function main(): Promise<void> {
  if (only) console.log(`--only=${only}`);

  if (only === undefined || only === 'eras') {
    runErasBuild();
    return;
  }

  console.log(`no builder named ${only}; available: eras`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
