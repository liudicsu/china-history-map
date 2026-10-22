export type IssueLevel = 'error' | 'warn';

export interface Issue {
  level: IssueLevel;
  file: string;
  path: string;
  message: string;
}

export function countIssues(issues: Issue[]): { errors: number; warnings: number } {
  let errors = 0;
  let warnings = 0;
  for (const issue of issues) {
    if (issue.level === 'error') errors += 1;
    else warnings += 1;
  }
  return { errors, warnings };
}

export function reportIssues(label: string, issues: Issue[]): void {
  for (const issue of issues) {
    const location = issue.path ? `${issue.file}:${issue.path}` : issue.file;
    console.log(`${issue.level.toUpperCase()} ${location}: ${issue.message}`);
  }
  const { errors, warnings } = countIssues(issues);
  console.log(`${label}: ${errors} error(s), ${warnings} warning(s)`);
  if (errors > 0) process.exitCode = 1;
}
