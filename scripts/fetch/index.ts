import { runDdbcFetch } from './ddbc-time';
import { runGeoBoundariesFetch } from './geoboundaries';
import { runNaturalEarthFetch } from './naturalearth';
import { runWikisourceFetch } from './wikisource';
import { runWikisourceIndex } from './wikisource-index';

const onlyArg = process.argv.find((arg) => arg.startsWith('--only='));
const only = onlyArg?.slice('--only='.length);

async function main(): Promise<void> {
  if (only) console.log(`--only=${only}`);

  if (only === undefined) {
    await runWikisourceFetch();
    await runDdbcFetch();
    await runNaturalEarthFetch();
    await runGeoBoundariesFetch();
    return;
  }

  if (only === 'wikisource') {
    await runWikisourceFetch();
    return;
  }

  if (only === 'wikisource-index') {
    await runWikisourceIndex();
    return;
  }

  if (only === 'ddbc-time') {
    await runDdbcFetch();
    return;
  }

  if (only === 'naturalearth') {
    await runNaturalEarthFetch();
    return;
  }

  if (only === 'geoboundaries') {
    await runGeoBoundariesFetch();
    return;
  }

  console.log(
    `no fetcher named ${only}; available: wikisource, wikisource-index, ddbc-time, naturalearth, geoboundaries`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
