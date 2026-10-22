import { runWikisourceFetch } from './wikisource';
import { runWikisourceIndex } from './wikisource-index';

const onlyArg = process.argv.find((arg) => arg.startsWith('--only='));
const only = onlyArg?.slice('--only='.length);

async function main(): Promise<void> {
  if (only) console.log(`--only=${only}`);

  if (only === undefined || only === 'wikisource') {
    await runWikisourceFetch();
    return;
  }

  if (only === 'wikisource-index') {
    await runWikisourceIndex();
    return;
  }

  console.log(`no fetcher named ${only}; available: wikisource, wikisource-index`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
