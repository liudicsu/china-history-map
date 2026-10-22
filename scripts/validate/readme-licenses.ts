import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PACKAGE_ID, PACKAGE_LICENSE, type PackageId } from '../../schema/enums';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';

/** One package licence statement in README (`- \`eras\`：CC BY-SA 4.0（…）`). */
export interface ReadmeLicenseLine {
  pkg: string;
  /** Licence text as written, e.g. `CC BY-SA 4.0`. */
  text: string;
  /** SPDX-style id derived from the text, e.g. `CC-BY-SA-4.0`. */
  spdx: string;
  line: number;
}

const LINE_PATTERN = /^\s*[-*]\s+`([a-z0-9-]+)`\s*[：:]\s*([^（(，,；;]+)/u;

/** Turn `CC BY-NC-SA 4.0` / `ODbL 1.0` into the SPDX form used by schema/enums.ts. */
export function licenseTextToSpdx(text: string): string {
  return text.trim().replace(/\s+/g, '-');
}

/** Parse the `## 许可` section of README into package licence statements. */
export function parseReadmeLicenses(readme: string): ReadmeLicenseLine[] {
  const lines = readme.split(/\r?\n/);
  const start = lines.findIndex((line) => /^##\s+许可\s*$/.test(line));
  if (start < 0) return [];
  const found: ReadmeLicenseLine[] = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index]!;
    if (/^##\s/.test(line)) break;
    const match = LINE_PATTERN.exec(line);
    if (!match) continue;
    const text = match[2]!.trim();
    found.push({ pkg: match[1]!, text, spdx: licenseTextToSpdx(text), line: index + 1 });
  }
  return found;
}

/** Every README package statement must name a known package and match PACKAGE_LICENSE. */
export function checkReadmeLicenses(readme: string, file = 'README.md'): Issue[] {
  const issues: Issue[] = [];
  const statements = parseReadmeLicenses(readme);
  if (statements.length === 0) {
    issues.push({
      level: 'error',
      file,
      path: '## 许可',
      message: 'README 缺少各数据包的许可声明',
    });
  }
  const seen = new Set<string>();
  for (const statement of statements) {
    const path = `line ${statement.line}`;
    if (!(PACKAGE_ID as readonly string[]).includes(statement.pkg)) {
      issues.push({ level: 'error', file, path, message: `未知数据包 \`${statement.pkg}\`` });
      continue;
    }
    if (seen.has(statement.pkg)) {
      issues.push({ level: 'error', file, path, message: `数据包 \`${statement.pkg}\` 重复声明` });
    }
    seen.add(statement.pkg);
    const expected = PACKAGE_LICENSE[statement.pkg as PackageId];
    if (statement.spdx !== expected) {
      issues.push({
        level: 'error',
        file,
        path,
        message: `README 写 \`${statement.pkg}\` 为 ${statement.text}，与 schema/enums.ts 的 ${expected} 不符`,
      });
    }
  }
  return issues;
}

export function main(): void {
  const readmePath = join(ROOT_DIR, 'README.md');
  if (!existsSync(readmePath)) return;
  const readme = readFileSync(readmePath, 'utf8');
  reportIssues('readme-licenses', checkReadmeLicenses(readme));
}

if (isMain(import.meta.url)) main();
