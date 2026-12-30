/**
 * Terrain / hillshade controller: Mapterhorn → AWS → same-origin fallback,
 * exaggeration, pitch, and 3D downgrade (DESIGN §10).
 */
import type { Map as MapLibreMap, RasterDEMSourceSpecification } from 'maplibre-gl';
import { PMTiles } from 'pmtiles';
import { getPmtilesProtocol } from '../maplibre-setup';
import { shouldDisable3dTerrain } from './capabilities';
import { getInitialOnlineState, shouldDowngradeTerrainForOffline } from '@/offline/network-status';
import {
  AWS_TERRAIN_TILES,
  DEM_PRIMARY_TIMEOUT_MS,
  DEM_SOURCE_IDS,
  awsDemSource,
  localCnDemSource,
  localMvpDemSource,
  mapterhornDemSource,
  type DemProvider,
} from './sources';

export const HILLSHADE_LAYER_ID = 'terrain-hillshade';
export const DEFAULT_EXAGGERATION = 1.5;
export const TERRAIN_PITCH = 55;

export type TerrainControllerOptions = {
  appOrigin: string;
  baseUrl: string;
  /** Override fetch for primary probe (tests). */
  fetchImpl?: typeof fetch;
  now?: () => number;
};

export type TerrainState = {
  enabled: boolean;
  provider: DemProvider;
  exaggeration: number;
  disable3d: boolean;
  disableReason: string | null;
  hillshadeOnly: boolean;
};

function ensureSource(map: MapLibreMap, id: string, spec: RasterDEMSourceSpecification): void {
  if (map.getSource(id)) return;
  if (typeof spec.url === 'string' && spec.url.startsWith('pmtiles://')) {
    const protocol = getPmtilesProtocol();
    const inner = spec.url.slice('pmtiles://'.length);
    if (protocol.get(inner) === undefined) protocol.add(new PMTiles(inner));
  }
  map.addSource(id, spec);
}

function ensureHillshade(map: MapLibreMap, sourceId: string): void {
  if (map.getLayer(HILLSHADE_LAYER_ID)) {
    map.setLayoutProperty(HILLSHADE_LAYER_ID, 'visibility', 'visible');
    // source is immutable on layer — remove/readd if switching
    const layer = map.getLayer(HILLSHADE_LAYER_ID) as { source?: string } | undefined;
    if (layer?.source === sourceId) return;
    map.removeLayer(HILLSHADE_LAYER_ID);
  }
  map.addLayer({
    id: HILLSHADE_LAYER_ID,
    type: 'hillshade',
    source: sourceId,
    maxzoom: 10,
    paint: {
      'hillshade-exaggeration': 0.35,
    },
    metadata: { 'chm:datasets': ['copernicus-glo30', 'mapterhorn'] },
  });
}

function activeSourceId(provider: DemProvider, zoom: number): string {
  if (provider === 'mapterhorn') return DEM_SOURCE_IDS.mapterhorn;
  if (provider === 'aws') return DEM_SOURCE_IDS.aws;
  return zoom > 7 ? DEM_SOURCE_IDS.localMvp : DEM_SOURCE_IDS.localCn;
}

async function probeMapterhorn(fetchImpl: typeof fetch, timeoutMs: number): Promise<boolean> {
  // One tile request to primary (DESIGN §10 first-screen).
  const url = 'https://tiles.mapterhorn.com/0/0/0.webp';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { signal: ctrl.signal, method: 'GET' });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export class TerrainController {
  private map: MapLibreMap;
  private opts: TerrainControllerOptions;
  private state: TerrainState;
  private probePromise: Promise<DemProvider> | null = null;
  private probeStartedAt: number | null = null;
  private probeFinishedAt: number | null = null;
  private baseDisable3d: boolean;
  private baseDisableReason: string | null;
  private offlineMode: boolean;

  constructor(map: MapLibreMap, opts: TerrainControllerOptions) {
    this.map = map;
    this.opts = opts;
    const downgrade = shouldDisable3dTerrain();
    this.baseDisable3d = downgrade.disable3d;
    this.baseDisableReason = downgrade.reason;
    const initialOnline = getInitialOnlineState();
    const offlineDecision = shouldDowngradeTerrainForOffline(initialOnline);
    this.offlineMode = offlineDecision.downgrade;
    const effectiveDisable3d = this.baseDisable3d || this.offlineMode;
    this.state = {
      enabled: false,
      provider: this.offlineMode ? 'local' : 'mapterhorn',
      exaggeration: DEFAULT_EXAGGERATION,
      disable3d: effectiveDisable3d,
      disableReason: this.baseDisable3d ? this.baseDisableReason : offlineDecision.reason,
      hillshadeOnly: effectiveDisable3d,
    };
    this.installSources();
  }

  getState(): TerrainState {
    return { ...this.state };
  }

  /** Elapsed ms for the DEM provider probe (null until resolveProvider starts). */
  getProbeElapsedMs(): number | null {
    if (this.probeStartedAt === null) return null;
    const end = this.probeFinishedAt ?? this.opts.now?.() ?? performance.now();
    return end - this.probeStartedAt;
  }

  /** Whether MapLibre terrain is currently set (3D, not hillshade-only). */
  hasTerrain(): boolean {
    return this.map.getTerrain() !== null;
  }

  private installSources(): void {
    const { appOrigin, baseUrl } = this.opts;
    ensureSource(this.map, DEM_SOURCE_IDS.mapterhorn, mapterhornDemSource());
    ensureSource(this.map, DEM_SOURCE_IDS.aws, awsDemSource());
    ensureSource(this.map, DEM_SOURCE_IDS.localCn, localCnDemSource(appOrigin, baseUrl));
    ensureSource(this.map, DEM_SOURCE_IDS.localMvp, localMvpDemSource(appOrigin, baseUrl));
  }

  async resolveProvider(): Promise<DemProvider> {
    if (this.probePromise) return this.probePromise;
    const fetchImpl = this.opts.fetchImpl ?? fetch;
    this.probeStartedAt = this.opts.now?.() ?? performance.now();
    this.probeFinishedAt = null;
    this.probePromise = (async () => {
      if (this.offlineMode || !getInitialOnlineState()) {
        return 'local';
      }
      const ok = await probeMapterhorn(fetchImpl, DEM_PRIMARY_TIMEOUT_MS);
      if (ok) return 'mapterhorn';
      // AWS probe (short); on failure → local
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), DEM_PRIMARY_TIMEOUT_MS);
        const res = await fetchImpl(
          AWS_TERRAIN_TILES.replace('{z}', '0').replace('{x}', '0').replace('{y}', '0'),
          { signal: ctrl.signal },
        );
        clearTimeout(timer);
        if (res.ok) return 'aws';
      } catch {
        /* fall through */
      }
      return 'local';
    })();
    const provider = await this.probePromise;
    this.probeFinishedAt = this.opts.now?.() ?? performance.now();
    this.state.provider = provider;
    return provider;
  }

  /** Force provider (E2E / tests). */
  setProvider(provider: DemProvider): void {
    this.state.provider = provider;
    if (this.state.enabled) this.applyTerrain();
  }

  setExaggeration(value: number): void {
    const next = Math.min(3, Math.max(1, value));
    this.state.exaggeration = next;
    if (this.state.enabled && !this.state.hillshadeOnly && this.map.getTerrain()) {
      this.map.setTerrain({
        source: activeSourceId(this.state.provider, this.map.getZoom()),
        exaggeration: next,
      });
    }
  }

  async enable(): Promise<void> {
    const provider = await this.resolveProvider();
    this.state.provider = provider;
    this.state.enabled = true;
    this.applyTerrain();
  }

  disable(): void {
    this.state.enabled = false;
    if (this.map.getTerrain()) this.map.setTerrain(null);
    if (this.map.getLayer(HILLSHADE_LAYER_ID)) {
      this.map.setLayoutProperty(HILLSHADE_LAYER_ID, 'visibility', 'none');
    }
    this.map.easeTo({ pitch: 0, duration: 400 });
  }

  async toggle(): Promise<void> {
    if (this.state.enabled) this.disable();
    else await this.enable();
  }

  setOfflineMode(offline: boolean): void {
    const decision = shouldDowngradeTerrainForOffline(!offline);
    this.offlineMode = decision.downgrade;
    if (this.offlineMode) {
      this.state.provider = 'local';
      this.probePromise = null;
    }
    const effectiveDisable3d = this.baseDisable3d || this.offlineMode;
    this.state.disable3d = effectiveDisable3d;
    this.state.hillshadeOnly = effectiveDisable3d;
    this.state.disableReason = this.baseDisable3d ? this.baseDisableReason : decision.reason;
    if (this.state.enabled) this.applyTerrain();
  }

  markFirstFrame(ms: number): void {
    const downgrade = shouldDisable3dTerrain({ firstFrameMs: ms });
    if (downgrade.disable3d) {
      this.baseDisable3d = true;
      this.baseDisableReason = downgrade.reason;
      this.state.disable3d = true;
      this.state.disableReason = downgrade.reason;
      this.state.hillshadeOnly = true;
      if (this.state.enabled) this.applyTerrain();
    }
  }

  private applyTerrain(): void {
    const sourceId = activeSourceId(this.state.provider, this.map.getZoom());
    ensureHillshade(this.map, sourceId);

    if (this.state.hillshadeOnly || this.state.disable3d) {
      if (this.map.getTerrain()) this.map.setTerrain(null);
      this.map.easeTo({ pitch: 0, duration: 400 });
      return;
    }

    this.map.setTerrain({
      source: sourceId,
      exaggeration: this.state.exaggeration,
    });
    this.map.easeTo({ pitch: TERRAIN_PITCH, duration: 600 });
  }
}
