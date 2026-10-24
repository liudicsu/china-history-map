/**
 * data:pin-sha 调度器。
 *
 * 始终刷新维基文库哈希锁；加 --fresh 时再哈希/下载数据集 zip（CHGIS V6）并写
 * 各自的 ARCHIVE 锁。两个工具的行为都只由它们各自的实现负责。
 */

import { isMain } from '../lib/cli';
import { runChgisPin } from './pin-dataset-sha';
import { runPinWikisource } from './pin-wikisource-sha';

export async function runPinSha(argv: string[]): Promise<void> {
  await runPinWikisource(argv);
  if (argv.includes('--fresh')) {
    await runChgisPin();
  }
}

if (isMain(import.meta.url)) {
  runPinSha(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
