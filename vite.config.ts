import { execFileSync } from 'node:child_process';
import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { buildReviewReportForRoot } from './scripts/validate/review';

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

export default defineConfig(() => {
  const buildKind = process.env.BUILD_KIND === 'release' ? 'release' : 'preview';
  const projectRoot = fileURLToPath(new URL('.', import.meta.url));

  return {
    base: '/china-history-map/',
    plugins: [react(), previewGate(buildKind), buildInfo(buildKind, projectRoot)],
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
