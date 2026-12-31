/** TR-175：加载 core 叙事 + osm 几何（运行时按 wall:* / fid 连接）。 */

export type WallNarrative = {
  id: string;
  type: 'wall';
  name: string;
  builder: string;
  builtFrom: number;
  builtTo?: number;
  period: string;
  context?: string[];
  remains?: string;
  structure?: string;
  geomRef: { pkg: 'osm' | 'core'; fid: number };
  dynastyGuess?: { regime: string; method: string; reviewed: boolean };
  anchor?: [number, number];
};

export type WallGeomFeature = GeoJSON.Feature<
  GeoJSON.LineString | GeoJSON.MultiLineString,
  {
    fid: number;
    osmId: number;
    wallId: string;
    dynastyGuessReviewed?: boolean;
  }
>;

let narrativesPromise: Promise<WallNarrative[]> | null = null;
let geomPromise: Promise<GeoJSON.FeatureCollection> | null = null;

export function loadWallNarratives(): Promise<WallNarrative[]> {
  if (!narrativesPromise) {
    narrativesPromise = fetch(`${import.meta.env.BASE_URL}data/core/walls.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`walls.json HTTP ${r.status}`);
        return r.json();
      })
      .then((doc: { walls?: WallNarrative[] }) => doc.walls ?? [])
      .catch((err) => {
        narrativesPromise = null;
        throw err;
      });
  }
  return narrativesPromise;
}

export function loadWallGeometry(): Promise<GeoJSON.FeatureCollection> {
  if (!geomPromise) {
    geomPromise = fetch(`${import.meta.env.BASE_URL}data/osm/walls-jin-jiehao.geojson`)
      .then((r) => {
        if (!r.ok) throw new Error(`walls-jin-jiehao.geojson HTTP ${r.status}`);
        return r.json();
      })
      .then((doc: GeoJSON.FeatureCollection) => doc)
      .catch((err) => {
        geomPromise = null;
        throw err;
      });
  }
  return geomPromise;
}

export function resetWallLoadCacheForTest(): void {
  narrativesPromise = null;
  geomPromise = null;
}

export function findWall(walls: WallNarrative[], id: string): WallNarrative | undefined {
  return walls.find((w) => w.id === id);
}

export function remainsLabel(remains: string | undefined): string {
  if (!remains || remains === 'unknown') return '未知';
  const map: Record<string, string> = {
    'well-preserved': '保存较好',
    partial: '部分残存',
    ruins: '遗址',
    traces: '痕迹',
    none: '无存',
  };
  return map[remains] ?? '未知';
}
