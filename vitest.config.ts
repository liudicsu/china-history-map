import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['tests/unit/**/*.test.ts', 'src/**/*.test.ts'],
          // DATA §5.4 acceptance cases need the built eras package; they run in `accept`.
          exclude: ['src/lib/era/era.test.ts'],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          name: 'gates',
          include: ['tests/gates/**/*.test.ts'],
          environment: 'node',
          testTimeout: 300_000,
        },
      },
      {
        extends: true,
        test: {
          name: 'accept',
          include: ['tests/accept/**/*.test.ts', 'src/lib/era/era.test.ts'], // gates run via --project gates (accept:m<N> passes both)
          environment: 'node',
          testTimeout: 600_000,
        },
      },
    ],
  },
});
