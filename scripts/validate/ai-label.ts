import { isMain } from '../lib/cli';
import { collectContentEntitiesWithIssues } from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';
import {
  buildReviewReportForRoot,
  formatCoverage,
  reviewCoverage,
} from '../lib/review-coverage';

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

export function main(): void {
  const { entities, issues } = collectContentEntitiesWithIssues();
  issues.push(...entities.flatMap(({ entity, file, path }) => checkAiLabel(entity, file, path)));
  const report = buildReviewReportForRoot();
  console.log(
    `ai-label review coverage: ${report.reviewed}/${report.entities} (${formatCoverage(reviewCoverage(report))})`,
  );

  reportIssues('ai-label', issues);
}

if (isMain(import.meta.url)) main();
