/**
 * ID validation helpers backed by the frozen registry.
 *
 * @see docs/DATA.md §0
 * @see schema/ids.registry.json
 */

import registry from './ids.registry.json';

interface IdsRegistry {
  version: number;
  frozen: string;
  prefixes: Record<string, string>;
}

const { prefixes } = registry as IdsRegistry;
const compiled = new Map<string, RegExp>();

/** Return the `{type}` prefix of an id, or undefined if there is no colon. */
export function idPrefix(id: string): string | undefined {
  const index = id.indexOf(':');
  if (index <= 0) return undefined;
  return id.slice(0, index);
}

/** Validate an id against the frozen DATA §0 prefix rules. */
export function isValidId(id: string): boolean {
  const prefix = idPrefix(id);
  if (prefix === undefined) return false;

  const pattern = prefixes[prefix];
  if (pattern === undefined) return false;

  let regex = compiled.get(prefix);
  if (regex === undefined) {
    regex = new RegExp(pattern);
    compiled.set(prefix, regex);
  }

  return regex.test(id);
}

export { registry as idsRegistry };
