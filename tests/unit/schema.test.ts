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

  it('@m1 accepts a Claim with method derived', async () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    const validate = ajv.compile(await readSchema('Claim'));

    const claim = {
      id: 'claim:fake-y-762',
      field: 'y',
      value: 762,
      sources: [{ id: 'zizhi-tongjian', license: 'PD' }],
      school: 'cn-mainstream',
    };

    expect(validate({ ...claim, method: 'derived' }), JSON.stringify(validate.errors)).toBe(true);
  });

  it('@m1 rejects a Claim whose method is a geometry method', async () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    const validate = ajv.compile(await readSchema('Claim'));

    const claim = {
      id: 'claim:fake-y-762',
      field: 'y',
      value: 762,
      sources: [{ id: 'zizhi-tongjian', license: 'PD' }],
      school: 'cn-mainstream',
    };

    expect(validate({ ...claim, method: 'hand-drawn' }), JSON.stringify(validate.errors)).toBe(
      false,
    );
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

  it('binds TerritoryPiece package to source (review 2)', async () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    const validate = ajv.compile(await readSchema('TerritoryPiece'));

    const handDrawn = {
      id: 'territory:northern-song',
      type: 'territory-piece',
      regimeId: 'regime:northern-song',
      vf: 960,
      vt: 1127,
      source: 'hand-drawn',
      method: 'hand-drawn',
      confidence: 'high',
      sources: [{ id: 'naturalearth', license: 'PD', tracedFrom: 'naturalearth' }],
      aiGenerated: true,
      geomRef: { pkg: 'core', fid: 12 },
    };
    const dissolved = {
      ...handDrawn,
      source: 'units-dissolve',
      method: 'algorithmic',
      geomRef: { pkg: 'admin', fid: 12 },
    };

    expect(validate(handDrawn), JSON.stringify(validate.errors)).toBe(true);
    expect(validate(dissolved), JSON.stringify(validate.errors)).toBe(true);
    expect(
      validate({ ...handDrawn, geomRef: { pkg: 'admin', fid: 12 } }),
      JSON.stringify(validate.errors),
    ).toBe(false);
    expect(
      validate({ ...dissolved, geomRef: { pkg: 'core', fid: 12 } }),
      JSON.stringify(validate.errors),
    ).toBe(false);
  });

  it('@m1 TerritoryPiece adminLevel: hand-drawn only, enum capital-direct-county', async () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    const validate = ajv.compile(await readSchema('TerritoryPiece'));
    const handDrawn = {
      id: 'piece:northern-song-tan-sc9-sanquanxian-1111',
      type: 'territory-piece',
      regimeId: 'regime:northern-song',
      vf: 1111,
      vt: 1111,
      subYear: true,
      source: 'hand-drawn',
      method: 'hand-drawn',
      confidence: 'low',
      sources: [
        { id: 'tan-atlas-6', license: 'LicenseRef-citation-only', tracedFrom: 'tan-atlas' },
      ],
      aiGenerated: true,
      geomRef: { pkg: 'core', fid: 76 },
    };
    expect(validate(handDrawn), JSON.stringify(validate.errors)).toBe(true);
    expect(
      validate({ ...handDrawn, adminLevel: 'capital-direct-county' }),
      JSON.stringify(validate.errors),
    ).toBe(true);
    expect(validate({ ...handDrawn, adminLevel: 'prefecture' })).toBe(false);
    expect(validate({ ...handDrawn, adminLevel: '' })).toBe(false);
    expect(validate({ ...handDrawn, adminLevel: null })).toBe(false);
    expect(
      validate({
        ...handDrawn,
        source: 'units-dissolve',
        method: 'algorithmic',
        geomRef: { pkg: 'admin', fid: 76 },
        adminLevel: 'capital-direct-county',
      }),
    ).toBe(false);
  });

  it('accepts sub-year Regime fields and segmented selfName (review 2)', async () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    const validate = ajv.compile(await readSchema('Regime'));

    const regime = {
      id: 'regime:wu-xi-shu',
      type: 'regime',
      name: '吴曦蜀',
      confidence: 'medium',
      sources: [{ id: 'songshi', license: 'PD' }],
      aiGenerated: true,
      start: 1207,
      end: 1207,
      startJdn: 2159691,
      endJdn: 2159732,
      subYear: true,
      beginEvent: '吴曦称蜀王',
      endEvent: '吴曦被杀',
      capitals: [{ settlementId: 'settlement:chengdu', from: 1207, to: 1207 }],
      labels: { polity: 'rebel', economy: 'agrarian', region: 'sichuan' },
      colorKey: 'wu-xi-shu',
      selfName: [
        { name: '大蒙古国', from: 1206, to: 1271 },
        { name: '大元', from: 1271, to: 1368 },
      ],
    };

    expect(validate(regime), JSON.stringify(validate.errors)).toBe(true);
    expect(validate({ ...regime, subYear: 'yes' })).toBe(false);
    expect(validate({ ...regime, selfName: [{ name: '大元' }] })).toBe(false);
  });

  it('validates EraEventDates runtime-join records', async () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    const validate = ajv.compile(await readSchema('EraEventDates'));

    const good = {
      'regime:northern-song': {
        jdn: 2159691,
        gregorian: '0960-02-04',
        sources: [{ id: 'ddbc-time', license: 'CC-BY-SA-3.0' }],
      },
    };
    expect(validate(good), JSON.stringify(validate.errors)).toBe(true);
    expect(
      validate({
        'regime:northern-song': {
          jdn: '2159691',
          gregorian: '0960-02-04',
          sources: [],
        },
      }),
    ).toBe(false);
  });

  it('validates HandPieceClip runtime-join records', async () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    const validate = ajv.compile(await readSchema('HandPieceClip'));

    const good = {
      'territory:northern-song': { action: 'hide' },
      'territory:southern-song': {
        action: 'clip',
        clipBy: ['territory:units-1200'],
      },
    };
    expect(validate(good), JSON.stringify(validate.errors)).toBe(true);
    expect(validate({ 'territory:northern-song': { action: 'crop' } })).toBe(false);
    expect(
      validate({ 'territory:southern-song': { action: 'clip', clipBy: 'territory:units-1200' } }),
    ).toBe(false);
  });

  it('compiles every generated JSON Schema', async () => {
    const files = (await readdir(schemaDir)).filter((file) => file.endsWith('.schema.json')).sort();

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
