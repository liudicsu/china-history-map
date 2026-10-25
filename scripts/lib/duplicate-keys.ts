/**
 * JSON/YAML 重复键检测（TR-18）。JSON.parse 与多数 YAML 加载器对重复键静默取最后一个，
 * 同一对象里写两遍同名键会让前一份内容无声失效（曾发生于 datasets.json 的 chgis-v6）。
 */
import { extname } from 'node:path';
import { parseDocument } from 'yaml';

export interface DuplicateKey {
  /** 所在对象的 JSON 路径（如 $.datasets）。 */
  path: string;
  key: string;
  /** 第二次（及之后）出现的行号，从 1 开始。 */
  line: number;
  /** 第一次出现的行号（JSON 才有）。 */
  firstLine?: number;
}

/** 在 JSON 文本中逐对象找重复键；文本不是合法 JSON 时抛错。 */
export function findJsonDuplicateKeys(text: string): DuplicateKey[] {
  const duplicates: DuplicateKey[] = [];
  let index = 0;
  const newlines: number[] = [];
  for (let i = 0; i < text.length; i += 1) if (text.charCodeAt(i) === 10) newlines.push(i);
  const lineAt = (position: number): number => {
    let low = 0;
    let high = newlines.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (newlines[mid]! < position) low = mid + 1;
      else high = mid;
    }
    return low + 1;
  };
  const fail = (message: string): never => {
    throw new Error(`JSON 解析失败（line ${lineAt(index)}）：${message}`);
  };
  const skipWhitespace = () => {
    while (index < text.length && /[ \t\r\n]/.test(text[index]!)) index += 1;
  };
  const readString = (): string => {
    const start = index;
    if (text[index] !== '"') fail('应为字符串');
    index += 1;
    while (index < text.length) {
      const char = text[index]!;
      if (char === '\\') {
        index += 2;
        continue;
      }
      if (char === '"') {
        index += 1;
        return JSON.parse(text.slice(start, index)) as string;
      }
      index += 1;
    }
    return fail('字符串未闭合');
  };
  const readValue = (path: string): void => {
    skipWhitespace();
    const char = text[index];
    if (char === '{') {
      index += 1;
      const seen = new Map<string, number>();
      skipWhitespace();
      if (text[index] === '}') {
        index += 1;
        return;
      }
      for (;;) {
        skipWhitespace();
        const keyStart = index;
        const key = readString();
        const line = lineAt(keyStart);
        const firstLine = seen.get(key);
        if (firstLine === undefined) seen.set(key, line);
        else duplicates.push({ path, key, line, firstLine });
        skipWhitespace();
        if (text[index] !== ':') fail('应为 :');
        index += 1;
        readValue(`${path}.${key}`);
        skipWhitespace();
        if (text[index] === ',') {
          index += 1;
          continue;
        }
        if (text[index] === '}') {
          index += 1;
          return;
        }
        fail('应为 , 或 }');
      }
    }
    if (char === '[') {
      index += 1;
      skipWhitespace();
      if (text[index] === ']') {
        index += 1;
        return;
      }
      for (let item = 0; ; item += 1) {
        readValue(`${path}[${item}]`);
        skipWhitespace();
        if (text[index] === ',') {
          index += 1;
          continue;
        }
        if (text[index] === ']') {
          index += 1;
          return;
        }
        fail('应为 , 或 ]');
      }
    }
    if (char === '"') {
      readString();
      return;
    }
    const literal = /^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(
      text.slice(index, index + 64),
    );
    if (!literal) fail('无法识别的值');
    index += literal![0].length;
  };
  readValue('$');
  skipWhitespace();
  if (index !== text.length) fail('值后有多余内容');
  // 结构合法性以 JSON.parse 为准（字符串转义等）。
  JSON.parse(text);
  return duplicates;
}

/** 在 YAML 文本中找重复映射键（yaml 库 uniqueKeys 检查，含合并前的同级重复）。 */
export function findYamlDuplicateKeys(text: string): DuplicateKey[] {
  const document = parseDocument(text, { uniqueKeys: true, prettyErrors: true });
  const duplicates: DuplicateKey[] = [];
  for (const error of document.errors) {
    if (error.code !== 'DUPLICATE_KEY') continue;
    const line = error.linePos?.[0]?.line ?? 0;
    const match = /^Map keys must be unique/.exec(error.message);
    duplicates.push({
      path: '$',
      key: match ? text.slice(error.pos[0], error.pos[1]).trim() : error.message,
      line,
    });
  }
  const other = document.errors.find((error) => error.code !== 'DUPLICATE_KEY');
  if (other) throw new Error(`YAML 解析失败：${other.message.split('\n')[0]}`);
  return duplicates;
}

/** 按扩展名（.json/.geojson 或 .yaml/.yml）检测重复键。 */
export function findDuplicateKeys(text: string, file: string): DuplicateKey[] {
  const extension = extname(file).toLowerCase();
  if (extension === '.json' || extension === '.geojson') return findJsonDuplicateKeys(text);
  return findYamlDuplicateKeys(text);
}
