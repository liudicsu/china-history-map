import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Feature } from 'geojson';
import { describe, expect, it } from 'vitest';
import { writeLayerFileStreaming } from '../../scripts/build/regimes';

// TR-67：借图层逐要素流式写出须与整体 JSON.stringify(…, null, 2) 逐字节相同。
function whole(features: Feature[]): string {
  return `${JSON.stringify({ type: 'FeatureCollection', features }, null, 2)}\n`;
}

function streamed(features: Feature[]): string {
  const dir = mkdtempSync(join(tmpdir(), 'chm-stream-'));
  try {
    const path = join(dir, 'borrow.geojson');
    writeLayerFileStreaming(path, features);
    return readFileSync(path, 'utf8');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const square = (x: number): Feature => ({
  type: 'Feature',
  properties: {
    id: `piece:fx-${x}`,
    regimeId: 'regime:western-xia',
    y0: 1127,
    y1: 1205,
    approx: '邻年近似、借 1111 谭图',
    note: '含换行\n与 "引号"、反斜杠 \\ 与 -{x}-',
    nested: { list: [1, 2, { a: null }], empty: [], obj: {} },
    skipped: undefined,
  },
  geometry: {
    type: 'MultiPolygon',
    coordinates: [
      [
        [
          [x, 0],
          [x + 1, 0],
          [x + 1, 1],
          [x, 0],
        ],
      ],
    ],
  },
});

describe('@m1 TR-67 writeLayerFileStreaming', () => {
  it('@m1 is byte-identical to the whole-string writer for 0, 1 and many features', () => {
    for (const features of [[], [square(0)], [square(0), square(2), square(4)]]) {
      const text = streamed(features);
      expect(text).toBe(whole(features));
      expect(JSON.parse(text)).toEqual(JSON.parse(whole(features)));
    }
  });
});
