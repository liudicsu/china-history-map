/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly BUILD_KIND?: 'preview' | 'release';
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
