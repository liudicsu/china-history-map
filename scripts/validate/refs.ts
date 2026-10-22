import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMain } from '../lib/cli';
import {
  ROOT_DIR,
  contentDocumentsWithIssues,
  findContentEntities,
  isRecord,
  parseDataFileResult,
} from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';

export interface IdLoadResult {
  ids: string[];
  issue?: Issue;
}

export interface BibliographyEntry {
  id: string;
  [key: string]: unknown;
}

export interface BibliographyLoadResult extends IdLoadResult {
  entries: BibliographyEntry[];
}

export const PUBLISHER_HOSTS = [
  'cambridge.org',
  'hup.harvard.edu',
  'asiacenter.harvard.edu',
  'yalebooks.yale.edu',
  'zhbc.com.cn',
  'fudanpress.com',
  'fudanpress.com.cn',
  'sinomaps.com',
  'press.princeton.edu',
  'global.oup.com',
  'brill.com',
  'sscp.cssn.cn',
  'ssap.com.cn',
] as const;

/**
 * National / state library catalogues and union catalogues. A catalogue
 * record (title, edition, publisher, year) is accepted like a publisher page.
 */
export const LIBRARY_CATALOGUE_HOSTS = [
  'nlc.cn',
  'sl.nsw.gov.au',
  'nla.gov.au',
  'loc.gov',
  'worldcat.org',
  'bl.uk',
  'ndl.go.jp',
  'ncl.edu.tw',
] as const;

/** Academic domains whose catalogue/OPAC hosts count as university OPACs. */
const ACADEMIC_SUFFIXES = [
  'edu',
  'edu.cn',
  'edu.hk',
  'edu.tw',
  'edu.au',
  'ac.uk',
  'ac.jp',
  'ac.kr',
] as const;

/** Host labels that identify a library catalogue (OPAC) on an academic domain. */
const OPAC_LABELS = new Set([
  'catalog',
  'catalogue',
  'opac',
  'library',
  'lib',
  'searchworks',
  'hollis',
]);

/** University OPAC: an academic domain host with a catalogue/library label, e.g. catalog.princeton.edu. */
export function isUniversityOpacHost(host: string): boolean {
  const suffix = ACADEMIC_SUFFIXES.find((s) => host.endsWith(`.${s}`));
  if (!suffix) return false;
  const labels = host.slice(0, -(suffix.length + 1)).split('.');
  // the last label is the institution itself (princeton, cornell, fudan, ...)
  return labels.slice(0, -1).some((label) => OPAC_LABELS.has(label));
}

const WEAK_HOSTS = [
  'douban.com',
  'wikipedia.org',
  'baike.baidu.com',
  'baike.sogou.com',
  'baike.so.com',
  'baike.com',
  'zhihu.com',
  'jd.com',
  'dangdang.com',
  'kongfz.com',
] as const;

function hostOf(url: string): string | null {
  try {
    const withProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(url) ? url : `https://${url}`;
    const host = new URL(withProtocol).hostname.toLowerCase().replace(/\.$/, '');
    return host || null;
  } catch {
    return null;
  }
}

function matchesHost(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

/**
 * Classify the strength of a bibliography `verifiedBy` URL.
 *
 * strong: a known publisher host, or a library catalogue record — national /
 * state libraries (NLC, State Library of NSW, NLA, Library of Congress, ...),
 * WorldCat, or a university OPAC (catalogue host on an academic domain).
 * weak: encyclopaedias, wikis and bookshops. Anything else is unknown.
 */
export function classifyVerifiedBy(url: string): 'strong' | 'weak' | 'unknown' {
  const host = hostOf(url);
  if (!host) return 'unknown';

  if (LIBRARY_CATALOGUE_HOSTS.some((domain) => matchesHost(host, domain))) return 'strong';
  if (isUniversityOpacHost(host)) return 'strong';
  if (PUBLISHER_HOSTS.some((domain) => matchesHost(host, domain))) return 'strong';

  if (host.includes('amazon.')) return 'weak';
  if (WEAK_HOSTS.some((domain) => matchesHost(host, domain))) return 'weak';

  return 'unknown';
}

/**
 * Warn (never error) about bibliography entries whose verification URL is a
 * weak or unknown source.
 */
export function checkVerifiedBySources(entries: Iterable<BibliographyEntry>): Issue[] {
  const issues: Issue[] = [];
  let index = 0;

  for (const entry of entries) {
    const currentIndex = index;
    index += 1;

    const verifiedBy = entry.verifiedBy;
    if (typeof verifiedBy !== 'string' || verifiedBy.trim().length === 0) continue;

    const strength = classifyVerifiedBy(verifiedBy);
    if (strength === 'strong') continue;

    const host = hostOf(verifiedBy) ?? verifiedBy;
    issues.push({
      level: 'warn',
      file: 'data-src/bibliography.yaml',
      path: `$[${currentIndex}].verifiedBy`,
      message:
        strength === 'weak'
          ? `书目 ${entry.id} 的 verifiedBy 为弱来源（${host}）；须改用出版社页面、CIP 数据或图书馆书目记录（国家/州立图书馆、WorldCat、大学 OPAC）`
          : `书目 ${entry.id} 的 verifiedBy（${host}）不是出版社页面、CIP 数据或图书馆书目记录（国家/州立图书馆、WorldCat、大学 OPAC）`,
    });
  }

  return issues;
}

export function loadBibliographyEntriesWithIssues(
  filePath: string = join(ROOT_DIR, 'data-src', 'bibliography.yaml'),
): BibliographyLoadResult {
  if (!existsSync(filePath)) return { ids: [], entries: [] };
  const result = parseDataFileResult(filePath);
  if (result.issue) return { ids: [], entries: [], issue: result.issue };
  const parsed = result.data;
  const rawEntries = Array.isArray(parsed)
    ? parsed
    : isRecord(parsed) && Array.isArray(parsed.entries)
      ? parsed.entries
      : [];
  const entries = rawEntries.filter(
    (entry): entry is BibliographyEntry => isRecord(entry) && typeof entry.id === 'string',
  );
  return { ids: entries.map((entry) => entry.id), entries };
}

export function loadBibliographyWithIssues(
  filePath: string = join(ROOT_DIR, 'data-src', 'bibliography.yaml'),
): IdLoadResult {
  const { ids, issue } = loadBibliographyEntriesWithIssues(filePath);
  return issue ? { ids, issue } : { ids };
}

export function loadDatasetWithIssues(
  filePath: string = join(dirname(fileURLToPath(import.meta.url)), 'datasets.json'),
): IdLoadResult {
  if (!existsSync(filePath)) return { ids: [] };
  const result = parseDataFileResult(filePath);
  if (result.issue) return { ids: [], issue: result.issue };
  const parsed = result.data;
  const registry = isRecord(parsed) && isRecord(parsed.datasets) ? parsed.datasets : parsed;
  return { ids: isRecord(registry) ? Object.keys(registry) : [] };
}

export function loadBibliographyIds(
  filePath: string = join(ROOT_DIR, 'data-src', 'bibliography.yaml'),
): string[] {
  return loadBibliographyWithIssues(filePath).ids;
}

export function loadDatasetIds(
  filePath: string = join(dirname(fileURLToPath(import.meta.url)), 'datasets.json'),
): string[] {
  return loadDatasetWithIssues(filePath).ids;
}

export function loadDatasetLicenses(
  filePath: string = join(dirname(fileURLToPath(import.meta.url)), 'datasets.json'),
): Map<string, string> {
  if (!existsSync(filePath)) {
    throw new Error(`Dataset licenses file not found: ${filePath}`);
  }
  const result = parseDataFileResult(filePath);
  if (result.issue) {
    throw new Error(`Failed to parse dataset licenses file ${filePath}: ${result.issue.message}`);
  }
  const data = result.data;
  const registry = isRecord(data) && isRecord(data.datasets) ? data.datasets : data;
  const licenses = new Map<string, string>();
  if (isRecord(registry)) {
    for (const [id, entry] of Object.entries(registry)) {
      if (isRecord(entry) && typeof entry.license === 'string') {
        licenses.set(id, entry.license);
      }
    }
  }
  return licenses;
}

function checkSourceRefs(
  node: unknown,
  file: string,
  path: string,
  knownIds: Set<string>,
  issues: Issue[],
): void {
  if (Array.isArray(node)) {
    node.forEach((item, index) =>
      checkSourceRefs(item, file, `${path}[${index}]`, knownIds, issues),
    );
    return;
  }
  if (!isRecord(node)) return;

  for (const [key, child] of Object.entries(node)) {
    if (key === 'sources' && Array.isArray(child)) {
      child.forEach((source, index) => {
        if (!isRecord(source) || typeof source.id !== 'string') return;
        if (!knownIds.has(source.id)) {
          issues.push({
            level: 'error',
            file,
            path: `${path}.sources[${index}].id`,
            message: `来源 id 未登记：${source.id}`,
          });
        }
      });
    } else if (key === 'source' && isRecord(child) && typeof child.id === 'string') {
      if (!knownIds.has(child.id)) {
        issues.push({
          level: 'error',
          file,
          path: `${path}.source.id`,
          message: `来源 id 未登记：${child.id}`,
        });
      }
    }
    checkSourceRefs(child, file, `${path}.${key}`, knownIds, issues);
  }
}

export function checkRefs(value: unknown, file: string, knownIds: Iterable<string>): Issue[] {
  const issues: Issue[] = [];
  checkSourceRefs(value, file, '$', new Set(knownIds), issues);
  return issues;
}

// Page numbers in any of the forms 「页12」「頁 12」「12页」「第12页」「12頁」「第十二頁」 or `p. 12` / `pp. 12`.
const PAGE_NUMERAL = '[0-9０-９〇零一二三四五六七八九十百千]+';
const PAGE_NUMBER_PATTERN = new RegExp(
  `(?:[页頁]\\s*${PAGE_NUMERAL})|(?:${PAGE_NUMERAL}\\s*[页頁])|(?:\\bpp?\\.?\\s*[0-9]+)`,
  'iu',
);

function locatorHasPage(locator: unknown): boolean {
  if (typeof locator === 'string') return PAGE_NUMBER_PATTERN.test(locator);
  if (typeof locator === 'number') return Number.isInteger(locator);
  if (Array.isArray(locator)) return locator.some(locatorHasPage);
  if (!isRecord(locator)) return false;

  for (const key of ['page', 'pages', 'locator']) {
    const value = locator[key];
    if (key === 'locator' ? locatorHasPage(value) : value !== undefined && value !== null) {
      if (key === 'page' || key === 'pages') return true;
      if (typeof value === 'string' && PAGE_NUMBER_PATTERN.test(value)) return true;
      if (typeof value === 'number') return true;
      if (Array.isArray(value)) return value.length > 0;
    }
  }
  return false;
}

function sourceHasPage(source: Record<string, unknown>): boolean {
  return locatorHasPage(source.locator) || locatorHasPage(source.page);
}

interface LocatedSourceRef {
  source: Record<string, unknown>;
  path: string;
}

function collectSourceRefsWithPaths(
  node: unknown,
  refs: LocatedSourceRef[] = [],
  path = '$',
): LocatedSourceRef[] {
  if (Array.isArray(node)) {
    node.forEach((item, index) => collectSourceRefsWithPaths(item, refs, `${path}[${index}]`));
    return refs;
  }
  if (!isRecord(node)) return refs;

  for (const [key, child] of Object.entries(node)) {
    if (key === 'sources' && Array.isArray(child)) {
      child.forEach((source, index) => {
        if (isRecord(source)) {
          refs.push({ source, path: `${path}.sources[${index}]` });
        }
      });
    } else if (key === 'source' && isRecord(child)) {
      refs.push({ source: child, path: `${path}.source` });
    }
    collectSourceRefsWithPaths(child, refs, `${path}.${key}`);
  }
  return refs;
}

function collectSourceRefs(
  node: unknown,
  refs: Record<string, unknown>[] = [],
): Record<string, unknown>[] {
  for (const located of collectSourceRefsWithPaths(node)) refs.push(located.source);
  return refs;
}

const TEXT_BASIS_SOURCE_PATTERN = /^wikisource@\d+$/;

/**
 * Enforce the M1 citation marker: `pageVerified: false` means the locator only
 * names book and volume, backed by a pinned Wikisource revision.
 */
export function checkPageVerifiedReferences(value: unknown, file: string): Issue[] {
  const issues: Issue[] = [];

  for (const { source, path } of collectSourceRefsWithPaths(value)) {
    if (!Object.hasOwn(source, 'pageVerified')) continue;
    const pageVerified = source.pageVerified;

    if (typeof pageVerified !== 'boolean') {
      issues.push({
        level: 'error',
        file,
        path: `${path}.pageVerified`,
        message: 'pageVerified 必须是布尔值',
      });
      continue;
    }

    if (pageVerified) continue;

    const textBasis = source.textBasis;
    if (typeof textBasis !== 'string' || !TEXT_BASIS_SOURCE_PATTERN.test(textBasis)) {
      issues.push({
        level: 'error',
        file,
        path: `${path}.textBasis`,
        message: 'pageVerified: false 的引用须给出 textBasis（wikisource@<revid>）',
      });
    }

    if (sourceHasPage(source)) {
      issues.push({
        level: 'error',
        file,
        path: `${path}.locator`,
        message: 'pageVerified: false 的引用不应写页码（只写卷次）',
      });
    }
  }

  return issues;
}

function missingBibliographyFields(entry: BibliographyEntry): string[] {
  const missing: string[] = [];
  for (const field of ['edition', 'publisher', 'year']) {
    const value = entry[field];
    if (value === null || value === undefined || value === '') missing.push(field);
  }
  return missing;
}

function hasVerifiedNote(entry: BibliographyEntry): boolean {
  const note = entry.verifyNote;
  const hasNote = typeof note === 'string' && note.trim().length > 0;
  const verifiedBy = entry.verifiedBy;
  if (typeof verifiedBy === 'string' && verifiedBy.trim().length > 0) return true;
  return Object.hasOwn(entry, 'verified') && hasNote;
}

/**
 * Any bibliography entry referenced by a published entity with a page locator
 * must have a non-null edition, publisher and year, unless the entry carries a
 * verification note (verified: false + verifyNote, or verifiedBy).
 */
export function checkBibliographyPageReferences(
  value: unknown,
  file: string,
  entries: Iterable<BibliographyEntry>,
): Issue[] {
  const issues: Issue[] = [];
  const byId = new Map<string, BibliographyEntry>();
  for (const entry of entries) byId.set(entry.id, entry);

  const seen = new Set<string>();
  for (const located of findContentEntities(value, file)) {
    for (const source of collectSourceRefs(located.entity)) {
      if (source.pageVerified === false) continue;
      if (typeof source.id !== 'string' || !sourceHasPage(source)) continue;
      const entry = byId.get(source.id);
      if (!entry) continue;
      const missing = missingBibliographyFields(entry);
      if (missing.length === 0 || hasVerifiedNote(entry)) continue;

      const key = `${file}:${entry.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      issues.push({
        level: 'error',
        file,
        path: `${located.path}.sources`,
        message: `书目 ${entry.id} 被含页码的 locator 引用，但 ${missing.join('/')} 为 null，且没有 verified + verifyNote`,
      });
    }
  }

  return issues;
}

export function main(): void {
  const bibliography = loadBibliographyEntriesWithIssues();
  const datasets = loadDatasetWithIssues();
  const knownIds = new Set([...bibliography.ids, ...datasets.ids]);
  const { documents, issues } = contentDocumentsWithIssues();
  if (bibliography.issue) issues.push(bibliography.issue);
  if (datasets.issue) issues.push(datasets.issue);
  issues.push(...checkVerifiedBySources(bibliography.entries));
  issues.push(
    ...documents.flatMap((document) => checkRefs(document.data, document.file, knownIds)),
  );
  issues.push(
    ...documents.flatMap((document) =>
      checkBibliographyPageReferences(document.data, document.file, bibliography.entries),
    ),
  );
  issues.push(
    ...documents.flatMap((document) => checkPageVerifiedReferences(document.data, document.file)),
  );
  reportIssues('refs', issues);
}

if (isMain(import.meta.url)) main();
