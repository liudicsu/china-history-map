import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import Ajv from 'ajv';
import { describe, expect, it } from 'vitest';
import { isValidId } from '../../schema/ids';

const schemaDir = resolve(import.meta.dirname, '../../schema');

async function readSchema(name: string): Promise<Record<string, unknown>> {
  return JSON.parse(await readFile(resolve(schemaDir, `${name}.schema.json`), 'utf8')) as Record<
    string,
    unknown
  >;
}

describe('schema', () => {
  it('accepts a valid EntityBase and rejects missing or false aiGenerated', async () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    const validate = ajv.compile(await readSchema('EntityBase'));

    const entity = {
      id: 'unit:hvd_40079',
      type: 'unit',
      name: '钱塘县',
      confidence: 'high',
      sources: [{ id: 'tgaz', license: 'CHGIS-EULA' }],
      aiGenerated: true,
    };

    expect(validate(entity), JSON.stringify(validate.errors)).toBe(true);
    expect(validate({ ...entity, aiGenerated: undefined })).toBe(false);
    expect(validate({ ...entity, aiGenerated: false })).toBe(false);
  });

  it('validates ids against DATA §0', () => {
    expect(isValidId('place:cn-330102')).toBe(true);
    expect(isValidId('place:hangzhou')).toBe(false);
    expect(isValidId('unit:hvd_40079')).toBe(true);
    expect(isValidId('unit:x-local-name')).toBe(true);
    expect(isValidId('regime:later-zhou')).toBe(true);
    expect(isValidId('water:yellow-river@1128')).toBe(true);
    expect(isValidId('wall-structure:352101')).toBe(true);
  });

  it('compiles every generated JSON Schema', async () => {
    const files = (await readdir(schemaDir))
      .filter((file) => file.endsWith('.schema.json'))
      .sort();

    expect(files.length).toBeGreaterThan(0);

    const ajv = new Ajv({ allErrors: true, strict: false });
    for (const file of files) {
      const schema = JSON.parse(await readFile(resolve(schemaDir, file), 'utf8')) as Record<
        string,
        unknown
      >;
      expect(() => ajv.compile(schema), file).not.toThrow();
    }
  });
});
