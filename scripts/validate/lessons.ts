/**
 * 课程门禁（DESIGN §18、TASKS 3.6；TR-97）：逐课校验引文对冻结页逐字、年份在滑杆范围、每题唯一答案。
 * 规则见 scripts/lib/lessons.ts。
 */
import { isMain } from '../lib/cli';
import { loadLessons } from '../lib/lessons';
import { reportIssues } from '../lib/issues';

export function main(): void {
  const { lessons, issues } = loadLessons();
  console.log(`lessons: ${lessons.length} lesson(s) checked`);
  reportIssues('lessons', issues);
}

if (isMain(import.meta.url)) main();
