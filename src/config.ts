export const MVP_RANGE = [907, 1280] as const;

const envBuildKind =
  import.meta.env?.BUILD_KIND ??
  (typeof process !== 'undefined' ? process.env.BUILD_KIND : undefined);

export const BUILD_KIND: 'preview' | 'release' =
  envBuildKind === 'release' ? 'release' : 'preview';
