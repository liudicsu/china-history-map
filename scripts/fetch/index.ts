import { runCbdbFetch } from './cbdb';
import { runChgisFetch } from './chgis-v6';
import { runDdbcFetch } from './ddbc-time';
import { runGeoBoundariesFetch } from './geoboundaries';
import { runNaturalEarthFetch } from './naturalearth';
import { runTgazApiFetch } from './tgaz-api';
import { runTgazDumpFetch } from './tgaz-dump';
import { runWikisourceFetch } from './wikisource';
import { runModoodFetch } from './modood';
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
    await runChgisFetch();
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

  if (only === 'chgis-v6') {
    await runChgisFetch();
    return;
  }

  // tgaz 是 admin/econ-nc 的重资产（Dataverse dump + API 抓取），不进默认管道：
  // CI/Pages 缓存未命中时绝不能去拉 Dataverse dump。
  if (only === 'tgaz') {
    await runTgazDumpFetch();
    await runTgazApiFetch();
    return;
  }

  // cbdb 同为 admin/econ-nc 大包（HF 7z ≈140MB），只走 --only=cbdb，不进默认流水线。
  if (only === 'cbdb') {
    await runCbdbFetch();
    return;
  }

  // modood 区划代码 + 民政部 2024 名称：只走 --only=modood，不进默认流水线。
  if (only === 'modood') {
    await runModoodFetch();
    return;
  }

  console.log(
    `no fetcher named ${only}; available: wikisource, wikisource-index, ddbc-time, naturalearth, geoboundaries, chgis-v6, tgaz, cbdb, modood`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
