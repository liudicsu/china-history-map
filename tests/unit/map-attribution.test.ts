import { describe, expect, it } from 'vitest';
import datasets from '../../scripts/validate/datasets.json';
import { mapAttribution } from '../../src/lib/attribution';
import { basemapStyle, layerDatasets, visibleDatasetIds } from '../../src/map/style';

const BASE_HREF = 'http://localhost:4173/china-history-map/';
const NATURAL_EARTH_LINES = datasets.naturalearth.attribution;
const GEOBOUNDARIES_LINES = datasets['geoboundaries-chn-adm2'].attribution;

describe('@m1 map attribution follows the visible layers', () => {
  it('lists both registered source lines at the default basemap zoom', () => {
    const style = basemapStyle(BASE_HREF);

    expect(mapAttribution(visibleDatasetIds(style, 3.5))).toEqual([
      ...NATURAL_EARTH_LINES,
      ...GEOBOUNDARIES_LINES,
    ]);
  });

  it('drops the Natural Earth line when every layer declaring it is hidden', () => {
    const style = basemapStyle(BASE_HREF);
    style.layers = style.layers.map((layer) =>
      layerDatasets(layer).includes('naturalearth')
        ? {
            ...layer,
            layout: { ...layer.layout, visibility: 'none' as const },
          }
        : layer,
    );

    expect(mapAttribution(visibleDatasetIds(style, 3.5))).toEqual([...GEOBOUNDARIES_LINES]);
  });
});
