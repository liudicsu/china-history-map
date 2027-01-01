import { rmSync } from 'node:fs';
import { join } from 'node:path';

/**
 * TR-234 P2-3：构建发布包时剔除前端运行期从不消费的打包压缩文件，
 * 避免随 public/data/osm 拷贝进入 release dist（不影响在线/离线读取的 GeoJSON）。
 */
export const RELEASE_EXCLUDED_DATA_FILES: readonly string[] = ['data/osm/osm-package.zip'];

export function pruneUnusedReleaseAssets(
  outDir: string,
  buildKind: 'preview' | 'release',
): string[] {
  if (buildKind !== 'release') return [];
  const removed: string[] = [];
  for (const relPath of RELEASE_EXCLUDED_DATA_FILES) {
    const absPath = join(outDir, relPath);
    rmSync(absPath, { force: true });
    removed.push(relPath);
  }
  return removed;
}
