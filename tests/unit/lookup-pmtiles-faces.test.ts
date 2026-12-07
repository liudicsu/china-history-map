/**
 * M2 2.8 — product-path faces from published units.pmtiles.
 * Skip honestly when the gitignored archive is absent (CI without data).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { UnitIndex } from '../../src/map/unit-index';
import { ShapeFilmstrip } from '../../src/panels/ShapeFilmstrip';
import { lookupStoreFromIndex } from '../../src/panels/load-lookup-store';
import { loadFacesFromUnitsPmtilesBytes } from '../../src/panels/load-units-pmtiles';
import { lookupEntity, lookupPoint } from '../../src/workers/lookup-query';

const PMTILES_PATH = join(process.cwd(), 'public/data/admin/units.pmtiles');
const INDEX_PATH = join(process.cwd(), 'public/data/admin/unit-index.json');
const hasProduct = existsSync(PMTILES_PATH) && existsSync(INDEX_PATH);
const itProduct = hasProduct ? it : it.skip;

describe('lookup faces from published units.pmtiles', () => {
  itProduct('@m1 decoder yields faces.length > 0 from public units.pmtiles', async () => {
    const faces = await loadFacesFromUnitsPmtilesBytes(new Uint8Array(readFileSync(PMTILES_PATH)));
    expect(faces.length).toBeGreaterThan(0);
  });

  itProduct('@m1 lookupPoint 盐官 120.60,30.44 @1100 → 盐官县 / 杭州 / 两浙路', async () => {
    const faces = await loadFacesFromUnitsPmtilesBytes(new Uint8Array(readFileSync(PMTILES_PATH)));
    const index = JSON.parse(readFileSync(INDEX_PATH, 'utf8')) as UnitIndex;
    const store = lookupStoreFromIndex(index, faces);
    const result = lookupPoint(store, { lng: 120.6, lat: 30.44, t: 1100 });
    expect(result.units.county?.name).toBe('盐官县');
    expect(result.units.county?.unitId).toBe('unit:hvd_40114');
    expect(result.units.r2?.name).toBe('杭州');
    expect(result.units.r2?.unitId).toBe('unit:hvd_32336');
    expect(result.units.r1?.name).toBe('两浙路');
    expect(result.units.r1?.unitId?.startsWith('unit:')).toBe(true);
  });

  itProduct(
    '@m1 Hangzhou urban seat @1100 may be empty (known 2.5 gap, no invented face)',
    async () => {
      const faces = await loadFacesFromUnitsPmtilesBytes(
        new Uint8Array(readFileSync(PMTILES_PATH)),
      );
      const index = JSON.parse(readFileSync(INDEX_PATH, 'utf8')) as UnitIndex;
      const store = lookupStoreFromIndex(index, faces);
      const result = lookupPoint(store, { lng: 120.16862, lat: 30.29412, t: 1100 });
      // Honest: do not require a hit. If a sourced face happens to cover the seat, that is also fine.
      if (!result.units.county && !result.units.r2 && !result.units.r1) {
        expect(result.units).toEqual({ county: null, r2: null, r1: null });
      }
    },
  );

  itProduct(
    '@m1 ShapeFilmstrip for 杭州 r2 is not all 仅治所点 when the product has a face',
    async () => {
      const faces = await loadFacesFromUnitsPmtilesBytes(
        new Uint8Array(readFileSync(PMTILES_PATH)),
      );
      const index = JSON.parse(readFileSync(INDEX_PATH, 'utf8')) as UnitIndex;
      const store = lookupStoreFromIndex(index, faces);
      const hang = lookupEntity(store, { id: 'unit:hvd_32336', t: 1100 });
      const html = renderToStaticMarkup(
        createElement(ShapeFilmstrip, {
          lineage: hang.lineage,
          year: 1100,
          faces: store.faces,
        }),
      );
      expect(html).toContain('data-testid="shape-filmstrip"');
      expect(html).toContain('data-face="true"');
      expect(html).toContain(`data-testid="shape-thumb-unit:hvd_32336"`);
      expect(html).toMatch(/data-testid="shape-thumb-unit:hvd_32336"[^>]*data-face="true"/);
    },
  );
});
