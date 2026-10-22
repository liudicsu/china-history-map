import { REVIEW_STATUS } from '../../schema/enums';
import { isMain } from '../lib/cli';
import { collectContentEntitiesWithIssues, isRecord } from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';

export function checkAiLabel(
  entity: Record<string, unknown>,
  file = '',
  path = '$',
): Issue[] {
  if (entity.aiGenerated === true) return [];
  return [
    {
      level: 'error',
      file,
      path,
      message: '内容实体缺少 aiGenerated: true',
    },
  ];
}

export interface ReviewCoverage {
  total: number;
  reviewed: number;
  percentReviewed: number;
  byStatus: Record<string, number>;
}

export function reviewCoverage(entities: Record<string, unknown>[]): ReviewCoverage {
  const byStatus: Record<string, number> = {
    ...Object.fromEntries(REVIEW_STATUS.map((status) => [status, 0])),
    none: 0,
  };
  let reviewed = 0;

  for (const entity of entities) {
    const review = entity.review;
    const status =
      isRecord(review) && typeof review.status === 'string' ? review.status : 'none';
    byStatus[status] = (byStatus[status] ?? 0) + 1;
    if (status !== 'none') reviewed += 1;
  }

  const total = entities.length;
  return {
    total,
    reviewed,
    percentReviewed: total === 0 ? 100 : (reviewed / total) * 100,
    byStatus,
  };
}

export function main(): void {
  const { entities, issues } = collectContentEntitiesWithIssues();
  issues.push(...entities.flatMap(({ entity, file, path }) => checkAiLabel(entity, file, path)));
  const coverage = reviewCoverage(entities.map(({ entity }) => entity));

  const statuses = Object.entries(coverage.byStatus)
    .filter(([, count]) => count > 0)
    .map(([status, count]) => `${status}=${count}`)
    .join(', ');
  console.log(
    `ai-label review coverage: ${coverage.reviewed}/${coverage.total} (${coverage.percentReviewed.toFixed(1)}%)${statuses ? ` [${statuses}]` : ''}`,
  );

  reportIssues('ai-label', issues);
}

if (isMain(import.meta.url)) main();
