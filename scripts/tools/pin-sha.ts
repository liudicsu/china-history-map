/**
 * `npm run data:pin-sha` 调度器：
 *
 * - 无参数：只回填维基文库 revid 锁定页 sha（scripts/tools/pin-wikisource-sha.ts），
 *   保持原有行为。
 * - `--fresh`：先跑维基文库 pin，再跑数据集 pin（CHGIS V6），两者都从实际字节
 *   计算，禁止手写 sha。`npm run data:pin-sha -- --fresh` 因此必须能 pin CHGIS。
 * - `--datasets`：只跑数据集 pin（scripts/tools/pin-dataset-sha.ts），按字节
 *   计算并写 `data-src/regimes/territory/upstream/chgis-v6/ARCHIVE.json`：
 *     npm run data:pin-sha -- --fresh --datasets
 */

import { runDatasetPinSha } from './pin-dataset-sha';
import { runWikisourcePinSha } from './pin-wikisource-sha';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const filtered = args.filter((arg) => arg !== '--datasets');

  if (args.includes('--datasets')) {
    await runDatasetPinSha(filtered);
    return;
  }

  if (filtered.includes('--fresh')) {
    await runWikisourcePinSha(filtered);
    await runDatasetPinSha(filtered);
    return;
  }

  await runWikisourcePinSha(filtered);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
