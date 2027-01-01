import { execFileSync } from 'node:child_process';
import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { join, resolve } from 'node:path';
import { buildReviewDoubtBundle } from './scripts/build/review-doubt';
import { pruneUnusedReleaseAssets } from './scripts/build/release-prune';
import { generateStaticPages } from './scripts/build/static-pages';
import { buildReviewReportForRoot } from './scripts/validate/review';
import {
  buildPrecacheList,
  collectShellBundleAssets,
  computePrecacheVersion,
  PRECACHE_DATA_FILES,
  type BundleItemLike,
} from './src/offline/precache-manifest';
import { renderServiceWorkerSource } from './src/offline/sw-template';

const AI_META = '<meta name="ai-generated" content="true" />';
const ROBOTS_META = '<meta name="robots" content="noindex" />';
const PREVIEW_BANNER =
  '<div id="preview-banner" role="note" data-testid="preview-banner">开发预览 · Development preview — 内容未经最终审校</div>';

function previewGate(buildKind: 'preview' | 'release'): Plugin {
  return {
    name: 'china-history-map:preview-gate',
    apply: 'build',
    transformIndexHtml(html) {
      let result = html.replace('</head>', `    ${AI_META}\n  </head>`);

      if (buildKind !== 'release') {
        result = result.replace('</head>', `    ${ROBOTS_META}\n  </head>`);
        result = result.replace(/<body([^>]*)>/, `<body$1>\n    ${PREVIEW_BANNER}`);
      }

      return result;
    },
  };
}

function resolveCommit(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA;
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

/**
 * Writes dist/build-info.json: { node, commit, buildKind } (round-2 A1).
 *
 * Release builds also emit dist/review-summary.json from the same exported
 * report builder as scripts/validate/review.ts. The summary is never written
 * into public/data/core, because that directory is a license package.
 */
function buildInfo(buildKind: 'preview' | 'release', projectRoot: string): Plugin {
  return {
    name: 'china-history-map:build-info',
    apply: 'build',
    generateBundle() {
      const info = { node: process.version, commit: resolveCommit(), buildKind };
      this.emitFile({
        type: 'asset',
        fileName: 'build-info.json',
        source: `${JSON.stringify(info, null, 2)}\n`,
      });

      const robotsTxt =
        buildKind === 'release'
          ? 'User-agent: *\nAllow: /\n\nSitemap: https://liudicsu.github.io/china-history-map/sitemap.xml\n'
          : 'User-agent: *\nDisallow: /\n';
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: robotsTxt,
      });

      const doubtBundle = buildReviewDoubtBundle(projectRoot);
      this.emitFile({
        type: 'asset',
        fileName: 'data/core/review-doubt.json',
        source: `${JSON.stringify(doubtBundle, null, 2)}\n`,
      });

      if (buildKind === 'release') {
        const report = buildReviewReportForRoot(projectRoot);
        this.emitFile({
          type: 'asset',
          fileName: 'review-summary.json',
          source: `${JSON.stringify(report, null, 2)}\n`,
        });
      }
    },
  };
}

function serviceWorkerPlugin(): Plugin {
  return {
    name: 'china-history-map:service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const shellFiles = collectShellBundleAssets(
        bundle as unknown as Record<string, BundleItemLike>,
      );
      const precacheUrls = buildPrecacheList(shellFiles, PRECACHE_DATA_FILES);
      const version = computePrecacheVersion(precacheUrls, resolveCommit());
      const manifest = { version, precacheUrls };
      this.emitFile({
        type: 'asset',
        fileName: 'sw-precache.json',
        source: `${JSON.stringify(manifest, null, 2)}\n`,
      });
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: renderServiceWorkerSource({ version, precacheUrls }),
      });
    },
  };
}

function staticPagesPlugin(buildKind: 'preview' | 'release', projectRoot: string): Plugin {
  let resolvedOutDir = join(projectRoot, 'dist');
  let resolvedBase = '/china-history-map/';
  return {
    name: 'china-history-map:static-pages',
    apply: 'build',
    configResolved(config) {
      resolvedOutDir = resolve(config.root, config.build.outDir);
      resolvedBase = config.base;
    },
    closeBundle() {
      pruneUnusedReleaseAssets(resolvedOutDir, buildKind);
      generateStaticPages({
        outDir: resolvedOutDir,
        dataDir: join(projectRoot, 'public', 'data'),
        reviewRootDir: projectRoot,
        siteBase: resolvedBase,
        buildKind,
      });
    },
  };
}

export default defineConfig(() => {
  const buildKind = process.env.BUILD_KIND === 'release' ? 'release' : 'preview';
  const projectRoot = fileURLToPath(new URL('.', import.meta.url));

  return {
    base: '/china-history-map/',
    build: {
      manifest: true,
      // TR-226：关闭动态依赖的 modulepreload 提示与依赖表，缩小首屏入口 JS；
      // 懒加载 chunk 仍由原生 import 加载，其 CSS 依赖仍由预加载辅助函数注入。
      modulePreload: false,
      rolldownOptions: {
        output: {
          // 合并首屏已有的小型共享依赖，减少静态依赖请求与独立压缩开销。
          codeSplitting: {
            groups: [
              {
                name: 'react',
                test: /node_modules\/(react|react-dom|scheduler|zustand)\//,
                includeDependenciesRecursively: false,
              },
              {
                name: 'config',
                test: /src\/(config\.ts|timeline\/year-clamp\.ts)/,
                includeDependenciesRecursively: false,
              },
            ],
          },
        },
      },
    },
    plugins: [
      react(),
      previewGate(buildKind),
      buildInfo(buildKind, projectRoot),
      serviceWorkerPlugin(),
      staticPagesPlugin(buildKind, projectRoot),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    define: {
      'import.meta.env.BUILD_KIND': JSON.stringify(buildKind),
      'process.env.BUILD_KIND': JSON.stringify(buildKind),
    },
  };
});
