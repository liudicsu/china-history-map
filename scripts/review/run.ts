/**
 * TR-170 / TASKS 3.7：核对 agent 运行入口（DESIGN §19.2）。
 *
 * 对每个 review 分母实体写出 review/<safeName>.json：
 * verdict/status ∈ pass|doubt|fail，逐句依据 + evidence.excerpt/sha256。
 *
 * 分母 = collectReviewTargets（内容实体 ∪ lesson/quiz/story/chapter）。
 * 引文核验复用 scripts/validate/quotes.ts（parseLocatorValue + checkQuote）。
 *
 * 实体级 verdict：任一句 fail → fail；无 fail 但有 doubt/无文本引文 → doubt；
 * 全部文本引文 pass → pass。冻结页存在但引文找不到 → fail（不得降为 doubt）。
 */
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR, isRecord } from '../lib/io';
import {
  collectReviewTargets,
  type ReviewTarget,
  type ReviewVerdict,
} from '../lib/review-coverage';
import {
  checkQuote,
  extractVerbatimExcerpt,
  parseLocatorValue,
  type QuoteCheckResult,
  type QuoteLocation,
} from '../validate/quotes';

export interface ReviewEvidence {
  excerpt: string;
  sha256: string;
  sourcePath?: string;
  sourceId?: string;
  textBasis?: string;
}

export interface ReviewSentence {
  claim: string;
  status: ReviewVerdict;
  rationale: string;
  evidence?: ReviewEvidence;
}

export interface ReviewRecord {
  entityId: string;
  type: string;
  verdict: ReviewVerdict;
  status: ReviewVerdict;
  rationale: string;
  sentences: ReviewSentence[];
  evidence?: ReviewEvidence;
  reviewedAt: string;
  reviewer: string;
}

interface QuoteClaim {
  quote: string;
  locator: unknown;
  sourceId?: string;
  path: string;
}

function sha256Text(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function safeFileName(entityId: string): string {
  return entityId.replace(/[\\/]+/g, '__');
}

function mergeLocator(locator: unknown, textBasis?: unknown): unknown {
  if (typeof textBasis !== 'string' || !textBasis) return locator;
  if (isRecord(locator)) {
    if (typeof locator.textBasis === 'string') return locator;
    return { ...locator, textBasis };
  }
  return locator;
}

/** Collect textual claims: string quote, citations[].quote, quote.text (StoryQuote). */
function extractClaims(target: ReviewTarget): QuoteClaim[] {
  const claims: QuoteClaim[] = [];

  if (target.type === 'lesson-quiz') {
    const cites = target.data.cites;
    if (Array.isArray(cites) && target.citationsByKey) {
      cites.forEach((key, index) => {
        if (typeof key !== 'string') return;
        const citation = target.citationsByKey?.get(key);
        if (!citation || typeof citation.quote !== 'string') {
          claims.push({
            quote: '',
            locator: undefined,
            path: `$.cites[${index}] (${key})`,
          });
          return;
        }
        claims.push({
          quote: citation.quote,
          locator: mergeLocator(citation.locator, citation.textBasis),
          sourceId: key,
          path: `$.cites[${index}]`,
        });
      });
    }
    return claims;
  }

  if (target.type === 'lesson') {
    if (Array.isArray(target.data.citations)) {
      target.data.citations.forEach((entry, index) => {
        if (!isRecord(entry) || typeof entry.quote !== 'string') return;
        claims.push({
          quote: entry.quote,
          locator: mergeLocator(entry.locator, entry.textBasis),
          sourceId: typeof entry.key === 'string' ? entry.key : undefined,
          path: `$.citations[${index}]`,
        });
      });
    }
    return claims;
  }

  if (target.type === 'story-chapter') {
    const quote = target.data.quote;
    if (isRecord(quote) && typeof quote.text === 'string') {
      claims.push({
        quote: quote.text,
        locator: mergeLocator(
          quote.locator,
          isRecord(quote.locator) ? quote.locator.textBasis : undefined,
        ),
        path: '$.quote',
      });
    }
    return claims;
  }

  if (target.type === 'story') {
    if (Array.isArray(target.data.chapters)) {
      target.data.chapters.forEach((chapter, index) => {
        if (!isRecord(chapter)) return;
        const quote = chapter.quote;
        if (isRecord(quote) && typeof quote.text === 'string') {
          claims.push({
            quote: quote.text,
            locator: mergeLocator(
              quote.locator,
              isRecord(quote.locator) ? quote.locator.textBasis : undefined,
            ),
            path: `$.chapters[${index}].quote`,
          });
        }
      });
    }
    return claims;
  }

  // Generic content entity: string quote fields + nested quote.text
  const visit = (node: unknown, path: string): void => {
    if (Array.isArray(node)) {
      node.forEach((item, index) => visit(item, `${path}[${index}]`));
      return;
    }
    if (!isRecord(node)) return;

    if (typeof node.quote === 'string' && node.quote.trim().length > 0) {
      claims.push({
        quote: node.quote,
        locator: mergeLocator(node.locator, node.textBasis),
        sourceId: typeof node.id === 'string' ? node.id : undefined,
        path,
      });
    } else if (isRecord(node.quote) && typeof node.quote.text === 'string') {
      claims.push({
        quote: node.quote.text,
        locator: mergeLocator(
          node.quote.locator ?? node.locator,
          isRecord(node.quote.locator) ? node.quote.locator.textBasis : node.quote.textBasis,
        ),
        sourceId: typeof node.id === 'string' ? node.id : undefined,
        path: `${path}.quote`,
      });
    }

    for (const [key, child] of Object.entries(node)) {
      if (key === 'quote' && isRecord(child)) continue;
      visit(child, `${path}.${key}`);
    }
  };
  visit(target.data, '$');
  return claims;
}

function classifyResult(result: QuoteCheckResult): ReviewVerdict {
  if (result.ok) return 'pass';
  if (result.reason === 'not-found' || result.reason === 'section-not-found') return 'fail';
  // missing-file / bad-locator / empty-quote → unverifiable
  return 'doubt';
}

function rationaleFor(
  verdict: ReviewVerdict,
  result: QuoteCheckResult,
  location: QuoteLocation | null,
): string {
  if (verdict === 'pass') {
    const page = location?.page ?? location?.chapter ?? '?';
    return `引文在冻结原文 ${location?.book ?? '?'}/${page} 中按 quotes.ts 规则核验通过。`;
  }
  if (verdict === 'fail') {
    if (result.reason === 'section-not-found') {
      return '冻结页存在但指定 heading 整行未找到（section-not-found）。';
    }
    return '冻结页存在但引文未在原文中找到（not-found）；不得降为 doubt。';
  }
  if (result.reason === 'missing-file') {
    return `冻结原文缺失：${result.textFile ?? 'unknown'}（诚实存疑）。`;
  }
  if (result.reason === 'empty-quote') return '引文为空，无法核验。';
  if (result.reason === 'bad-locator') return 'locator 无效或不完整，无法定位冻结原文。';
  return '无法核验（缺页/定位不完整）；诚实存疑。';
}

function reviewTarget(target: ReviewTarget): ReviewRecord {
  const wikisourceRoot = join(ROOT_DIR, 'data-raw', 'wikisource');
  const claims = extractClaims(target);
  const sentences: ReviewSentence[] = [];
  let passEvidence: ReviewEvidence | undefined;

  if (claims.length === 0) {
    const rationale =
      target.type === 'territory-piece'
        ? '疆域切片主要为几何/数据集来源，无可用冻结原文引文可核；诚实存疑。'
        : target.type === 'story-chapter' || target.type === 'story'
          ? '本章/专题无 quote.text 可核（或仅有二次整理说明）；诚实存疑，不编造摘录。'
          : '实体无可核验的冻结原文引文；诚实存疑，不编造摘录。';
    sentences.push({
      claim: typeof target.data.name === 'string' ? target.data.name : target.entityId,
      status: 'doubt',
      rationale,
    });
    return {
      entityId: target.entityId,
      type: target.type,
      verdict: 'doubt',
      status: 'doubt',
      rationale,
      sentences,
      reviewedAt: '2026-12-08',
      reviewer: 'scripts/review/run.ts',
    };
  }

  for (const claim of claims) {
    if (!claim.quote || claim.quote.trim().length === 0) {
      sentences.push({
        claim: '(empty)',
        status: 'doubt',
        rationale: `引用键缺失或引文为空（${claim.path}）。`,
      });
      continue;
    }
    const location = parseLocatorValue(claim.locator);
    if (!location) {
      sentences.push({
        claim: claim.quote,
        status: 'doubt',
        rationale: `locator 无法解析（${claim.path}）：${JSON.stringify(claim.locator)}`,
      });
      continue;
    }
    const result = checkQuote(claim.quote, location, wikisourceRoot);
    let status = classifyResult(result);
    let evidence: ReviewEvidence | undefined;
    if (status === 'pass') {
      const verbatim = extractVerbatimExcerpt(claim.quote, location, wikisourceRoot);
      if (!verbatim) {
        status = 'fail';
        sentences.push({
          claim: claim.quote,
          status,
          rationale:
            'normalizeText 可匹配，但冻结页中无唯一逐字 span 可作 evidence.excerpt；不得用实体 quote 冒充原文。',
        });
        continue;
      }
      evidence = {
        excerpt: verbatim.excerpt,
        sha256: sha256Text(verbatim.excerpt),
        sourcePath: verbatim.textFile.replace(`${ROOT_DIR}/`, ''),
        sourceId: claim.sourceId,
        textBasis: location.textBasis,
      };
      passEvidence ??= evidence;
    }
    sentences.push({
      claim: claim.quote,
      status,
      rationale:
        status === 'pass'
          ? `${rationaleFor(status, result, location)} evidence.excerpt 为冻结原文逐字 span。`
          : rationaleFor(status, result, location),
      evidence,
    });
  }

  let verdict: ReviewVerdict;
  let rationale: string;
  if (sentences.some((sentence) => sentence.status === 'fail')) {
    verdict = 'fail';
    rationale = `存在未在冻结原文中找到的引文（fail=${sentences.filter((s) => s.status === 'fail').length}）。`;
  } else if (sentences.every((sentence) => sentence.status === 'pass')) {
    verdict = 'pass';
    rationale = `全部文本引文按 quotes.ts 规则核验通过（${sentences.length} 条）。`;
  } else {
    verdict = 'doubt';
    rationale =
      '无 fail，但存在无法核验的引文或缺页/定位问题；诚实存疑（doubt 不得视为已发布核验通过）。';
  }

  return {
    entityId: target.entityId,
    type: target.type,
    verdict,
    status: verdict,
    rationale,
    sentences,
    evidence: passEvidence,
    reviewedAt: '2026-12-08',
    reviewer: 'scripts/review/run.ts',
  };
}

export function runReviews(rootDir: string = ROOT_DIR): {
  records: ReviewRecord[];
  pass: number;
  doubt: number;
  fail: number;
} {
  const { targets, issues } = collectReviewTargets(rootDir);
  if (issues.length > 0) {
    console.warn(
      `review/run: collector reported ${issues.length} parse issue(s); continuing with parsed targets`,
    );
  }
  const reviewDir = join(rootDir, 'review');
  mkdirSync(reviewDir, { recursive: true });

  const records: ReviewRecord[] = [];
  let pass = 0;
  let doubt = 0;
  let fail = 0;
  const byType = new Map<string, number>();

  for (const target of targets) {
    byType.set(target.type, (byType.get(target.type) ?? 0) + 1);
    const record = reviewTarget(target);
    records.push(record);
    if (record.verdict === 'pass') pass += 1;
    else if (record.verdict === 'doubt') doubt += 1;
    else fail += 1;
    writeFileSync(
      join(reviewDir, `${safeFileName(record.entityId)}.json`),
      `${JSON.stringify(record, null, 2)}\n`,
      'utf8',
    );
  }

  console.log(
    `review/run: wrote ${records.length} record(s) → review/ [pass=${pass}, doubt=${doubt}, fail=${fail}]`,
  );
  console.log(
    `review/run types: ${[...byType.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([type, count]) => `${type}=${count}`)
      .join(' ')}`,
  );
  return { records, pass, doubt, fail };
}

if (isMain(import.meta.url)) runReviews();
