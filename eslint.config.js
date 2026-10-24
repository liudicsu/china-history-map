import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'dist',
      'dist-release',
      'node_modules',
      'data-raw',
      'data-private',
      'public/data',
      // byte-pinned official declarations (HTML snapshots, UN PDFs); never lint
      'data-src/basemap/declarations',
      // byte-pinned upstream licence evidence (DATA §13 L10); never lint
      'data-src/basemap/upstream',
      'playwright-report',
      'test-results',
      // local agent working notes
      '.specs',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  reactHooks.configs.flat['recommended-latest'],
  {
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
  },
);
