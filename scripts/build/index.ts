import { runBasemapBuild } from './basemap';
import { runErasBuild } from './eras';
import { runLessonsBuild } from './lessons';
import { runStoriesBuild } from './stories';
import { runRegimesBuild } from './regimes';
import { runBlocksBuild } from './blocks';
import { runPlacesBuild } from './places';
import { runUnitsBuild } from './units-run';
import { runUnitIndexBuild } from './unit-index';
import { buildDem } from './dem';
import { runPassesBuild } from './passes';
import { runWallsBuild, runWallsCoreBuild } from './walls';
import { runCampaignsBuild } from './campaigns';
import { runGraphBuild } from './graph';
import { runOffroadBuild } from './offroad';
import { runEconBuild } from './econ';
import { runAttributionBuild } from './attribution';
import { runReviewDoubtBuild } from './review-doubt';
import { runCoreSourcesSync } from './sources';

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
  if (only === 'regimes') {
    await runRegimesBuild();
    return;
  }
  if (only === 'lessons') {
    runLessonsBuild();
    return;
  }
  if (only === 'stories') {
    runStoriesBuild();
    return;
  }
  if (only === 'units') {
    runUnitsBuild();
    return;
  }
  if (only === 'places') {
    runPlacesBuild();
    return;
  }
  if (only === 'blocks') {
    runBlocksBuild();
    return;
  }
  if (only === 'unit-index') {
    runUnitIndexBuild();
    return;
  }
  if (only === 'dem') {
    buildDem();
    return;
  }
  if (only === 'passes') {
    runPassesBuild();
    return;
  }
  if (only === 'walls') {
    await runWallsBuild();
    return;
  }
  if (only === 'walls-core') {
    runWallsCoreBuild();
    return;
  }
  if (only === 'campaigns') {
    runCampaignsBuild();
    return;
  }
  if (only === 'graph') {
    runGraphBuild();
    runOffroadBuild();
    return;
  }
  if (only === 'econ') {
    runEconBuild();
    return;
  }
  if (only === 'review-doubt') {
    runReviewDoubtBuild();
    return;
  }
  if (only === 'sources') {
    runCoreSourcesSync();
    return;
  }
  if (only === 'attribution') {
    runAttributionBuild();
    return;
  }
  if (only === undefined) {
    runErasBuild();
    await runBasemapBuild();
    await runRegimesBuild();
    runUnitsBuild();
    runPlacesBuild();
    runBlocksBuild();
    runUnitIndexBuild();
    runLessonsBuild();
    runStoriesBuild();
    runPassesBuild();
    await runWallsBuild();
    runCampaignsBuild();
    runGraphBuild();
    runOffroadBuild();
    runEconBuild();
    buildDem();
    runReviewDoubtBuild();
    runCoreSourcesSync();
    runAttributionBuild();
    return;
  }

  console.log(
    `no builder named ${only}; available: eras, basemap, regimes, lessons, stories, units, places, blocks, unit-index, dem, passes, walls, walls-core, campaigns, graph, econ, review-doubt, sources, attribution`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
