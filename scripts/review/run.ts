/**
 * TR-170 / TASKS 3.7：核对 agent 运行入口（DESIGN §19.2）。
 *
 * 对每个已发布内容实体（collectContentEntitiesWithIssues 分母）写出
 * review/<safeName>.json：verdict/status ∈ pass|doubt|fail，附逐句依据与
 * evidence.excerpt + sha256（摘录必须在 data-raw/wikisource 冻结原文中逐字可找到）。
 *
 * 规则：有可核验引文且在冻结页逐字命中 → pass；有文本主张但无法核验 → doubt；
 * 无文本主张（仅几何/数据集）→ doubt。本批不写 fail（证据不足用 doubt，不编造 pass）。
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR, collectContentEntitiesWithIssues, isRecord } from '../lib/io';
import { stripConversionMarkup } from '../lib/lessons';

export type ReviewStatus = 'pass' | 'doubt' | 'fail';

export interface ReviewEvidence {
  excerpt: string;
  sha256: string;
  sourcePath?: string;
  sourceId?: string;
  textBasis?: string;
}

export interface ReviewSentence {
  claim: string;
  status: ReviewStatus;
  rationale: string;
  evidence?: ReviewEvidence;
}

export interface ReviewRecord {
  entityId: string;
  type: string;
  verdict: ReviewStatus;
  status: ReviewStatus;
  rationale: string;
  sentences: ReviewSentence[];
  evidence?: ReviewEvidence;
  reviewedAt: string;
  reviewer: string;
}

interface QuoteCandidate {
  quote: string;
  locator?: unknown;
  textBasis?: unknown;
  id?: unknown;
  path: string;
}

function stripBookDecorations(name: string): string {
  return name
    .replace(/^[《「『]+/, '')
    .replace(/[》」』]+$/, '')
    .trim();
}

function parseLocator(locator: unknown): { book?: string; page?: string } {
  if (typeof locator === 'string') {
    const cleaned = locator.trim();
    const parts = cleaned
      .split(/[·・/／]/)
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      return { book: stripBookDecorations(parts[0]), page: parts.slice(1).join('') };
    }
    return {};
  }
  if (isRecord(locator)) {
    const book = typeof locator.book === 'string' ? stripBookDecorations(locator.book) : undefined;
    const page = typeof locator.page === 'string' ? locator.page : undefined;
    return { book, page };
  }
  return {};
}

function collectQuoteCandidates(entity: Record<string, unknown>): QuoteCandidate[] {
  const out: QuoteCandidate[] = [];
  const visit = (node: unknown, path: string): void => {
    if (Array.isArray(node)) {
      node.forEach((item, index) => visit(item, `${path}[${index}]`));
      return;
    }
    if (!isRecord(node)) return;
    if (typeof node.quote === 'string' && node.quote.trim().length > 0) {
      out.push({
        quote: node.quote,
        locator: node.locator,
        textBasis: node.textBasis,
        id: node.id,
        path,
      });
    }
    for (const [key, child] of Object.entries(node)) visit(child, `${path}.${key}`);
  };
  visit(entity, '$');
  return out;
}

function candidatePages(page: string): string[] {
  const pages = [page];
  if (page.endsWith('注')) pages.push(page.slice(0, -1));
  return [...new Set(pages)];
}

function frozenPath(book: string, page: string): string | null {
  for (const candidate of candidatePages(page)) {
    const path = join(ROOT_DIR, 'data-raw', 'wikisource', book, `${candidate}.txt`);
    if (existsSync(path)) return path;
  }
  return null;
}

function sha256Text(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function safeFileName(entityId: string): string {
  return entityId.replace(/[\\/]+/g, '__');
}

function reviewEntity(entity: Record<string, unknown>): ReviewRecord {
  const entityId = String(entity.id);
  const type = String(entity.type);
  const quotes = collectQuoteCandidates(entity);
  const sentences: ReviewSentence[] = [];
  let passEvidence: ReviewEvidence | undefined;

  for (const candidate of quotes) {
    const { book, page } = parseLocator(candidate.locator);
    const claim = candidate.quote;
    if (!book || !page) {
      sentences.push({
        claim,
        status: 'doubt',
        rationale: `引文路径不完整（locator=${JSON.stringify(candidate.locator)}），无法定位冻结原文。`,
      });
      continue;
    }
    const sourcePath = frozenPath(book, page);
    if (!sourcePath) {
      sentences.push({
        claim,
        status: 'doubt',
        rationale: `冻结原文缺失：data-raw/wikisource/${book}/${page}.txt（含去「注」回退仍未找到）。`,
      });
      continue;
    }
    const raw = readFileSync(sourcePath, 'utf8');
    const haystack = stripConversionMarkup(raw);
    if (!haystack.includes(candidate.quote)) {
      sentences.push({
        claim,
        status: 'doubt',
        rationale: `引文未在冻结原文 ${book}/${page} 中逐字出现（已去 -{x}-）。`,
      });
      continue;
    }
    const evidence: ReviewEvidence = {
      excerpt: candidate.quote,
      sha256: sha256Text(candidate.quote),
      sourcePath: sourcePath.replace(`${ROOT_DIR}/`, ''),
      sourceId: typeof candidate.id === 'string' ? candidate.id : undefined,
      textBasis: typeof candidate.textBasis === 'string' ? candidate.textBasis : undefined,
    };
    sentences.push({
      claim,
      status: 'pass',
      rationale: `引文在冻结原文 ${book}/${page} 中逐字命中。`,
      evidence,
    });
    passEvidence ??= evidence;
  }

  let status: ReviewStatus;
  let rationale: string;
  if (passEvidence) {
    status = 'pass';
    rationale = `至少一条引文在冻结维基文库原文中逐字可核（共 ${sentences.filter((s) => s.status === 'pass').length} 条 pass）。`;
  } else if (quotes.length > 0) {
    status = 'doubt';
    rationale =
      '实体含文本引文，但现有冻结页无法逐字核验（缺页、注页未冻结、或引文与冻结字面不一致）；不作 fail，亦不编造 pass。';
  } else {
    status = 'doubt';
    rationale =
      type === 'territory-piece'
        ? '疆域切片主要为几何/数据集来源，无可用冻结原文引文可核；诚实存疑，不编造摘录。'
        : '实体无可核验的冻结原文引文（或仅有几何/工程属性）；诚实存疑，不编造摘录。';
    sentences.push({
      claim: typeof entity.name === 'string' ? entity.name : entityId,
      status: 'doubt',
      rationale,
    });
  }

  return {
    entityId,
    type,
    verdict: status,
    status,
    rationale,
    sentences,
    evidence: passEvidence,
    reviewedAt: '2026-12-07',
    reviewer: 'scripts/review/run.ts',
  };
}

export function runReviews(rootDir: string = ROOT_DIR): {
  records: ReviewRecord[];
  pass: number;
  doubt: number;
  fail: number;
} {
  const { entities, issues } = collectContentEntitiesWithIssues(rootDir);
  if (issues.length > 0) {
    console.warn(
      `review/run: collector reported ${issues.length} parse issue(s); continuing with parsed entities`,
    );
  }
  const reviewDir = join(rootDir, 'review');
  mkdirSync(reviewDir, { recursive: true });

  const records: ReviewRecord[] = [];
  let pass = 0;
  let doubt = 0;
  let fail = 0;

  for (const { entity } of entities) {
    const record = reviewEntity(entity);
    records.push(record);
    if (record.verdict === 'pass') pass += 1;
    else if (record.verdict === 'doubt') doubt += 1;
    else fail += 1;
    const file = join(reviewDir, `${safeFileName(record.entityId)}.json`);
    writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`, 'utf8');
  }

  console.log(
    `review/run: wrote ${records.length} record(s) → review/ [pass=${pass}, doubt=${doubt}, fail=${fail}]`,
  );
  return { records, pass, doubt, fail };
}

if (isMain(import.meta.url)) runReviews();
