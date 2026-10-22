import { isRecord } from './io';

export interface StringEntry {
  value: string;
  path: string;
  key: string;
}

export function collectStringEntries(root: unknown, includeKeys = true): StringEntry[] {
  const entries: StringEntry[] = [];

  const visit = (node: unknown, currentPath: string, key: string): void => {
    if (typeof node === 'string') {
      entries.push({ value: node, path: currentPath, key });
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((item, index) => visit(item, `${currentPath}[${index}]`, key));
      return;
    }
    if (!isRecord(node)) return;

    for (const [childKey, child] of Object.entries(node)) {
      if (includeKeys) {
        entries.push({
          value: childKey,
          path: `${currentPath}.<key:${childKey}>`,
          key: childKey,
        });
      }
      visit(child, `${currentPath}.${childKey}`, childKey);
    }
  };

  visit(root, '$', '');
  return entries;
}

export function collectStrings(root: unknown): StringEntry[] {
  return collectStringEntries(root, false);
}
