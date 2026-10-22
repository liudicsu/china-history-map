// @writes core
export function buildCore(pkg: string): string {
  return `public/data/${pkg}/x.json`; // licenses-allow-dynamic-pkg: caller only passes core
}
