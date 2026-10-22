// @writes core
import { readFileSync } from 'node:fs';

export function buildCore(): string {
  return readFileSync('public/data/eras/eras.json', 'utf8');
}
