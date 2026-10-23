import { runBasemapBuild } from './basemap';
import { runErasBuild } from './eras';

const onlyArg = process.argv.find((arg) => arg.startsWith('--only='));
const only = onlyArg?.slice('--only='.length);

async function main(): Promise<void> {
  if (only) console.log(`--only=${only}`);

  if (only === 'eras') {
    runErasBuild();
    return;
  }
  if (only === 'basemap') {
    await runBasemapBuild();
    return;
  }
  if (only === undefined) {
    runErasBuild();
    await runBasemapBuild();
    return;
  }

  console.log(`no builder named ${only}; available: eras, basemap`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
