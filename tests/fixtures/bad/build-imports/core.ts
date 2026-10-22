import { buildEras } from './eras';

export const output = 'public/data/core/entities.json';

export function buildCore(): string {
  return `${output}:${buildEras()}`;
}
