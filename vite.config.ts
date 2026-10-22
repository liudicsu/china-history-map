import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  const buildKind = process.env.BUILD_KIND === 'release' ? 'release' : 'preview';

  return {
    base: '/china-history-map/',
    plugins: [react()],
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
