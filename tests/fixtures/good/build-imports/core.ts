// @writes core
import { helper } from './helper';

export const output = 'public/data/core/entities.json';

export function buildCore(): string {
  return `${output}:${helper()}`;
}
