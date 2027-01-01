import {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as maplibregl from 'maplibre-gl';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { createRetryableLazy } from '@/app/retryable-lazy';
import { mapAttribution } from '@/lib/attribution';
import { subscribeMapCommands, useMapCommands } from '@/store/map-commands';
import { useEntityPanel } from '@/store/entity-panel';
import { useMobileUi } from '@/store/mobile-ui';
import { useShortcuts } from '@/store/shortcuts';
import { useTableViews } from '@/store/table-views';
import { extractTerritoryKeyframeYears } from '@/shortcuts/model';
import {
  LONG_PRESS_MS,
  isLongPressMoved,
  isMobileViewport,
  placeLongPressMenu,
  shouldDefaultEnable3dTerrain,
  type LongPressMenuPlacement,
  snapOnMapTap,
} from '@/mobile/layout-model';
import { useIsMobile } from '@/mobile/useIsMobile';
import { MobileYearBadge } from '@/mobile/MobileYearBadge';
import { YearControl } from '@/timeline/YearControl';
import { ChartDockShell } from '@/charts/ChartDockShell';
import type { FeatureStateTarget } from '@/charts/hover-broadcast';
import { useChartDock } from '@/store/chart-dock';
import { LockPlaceButton } from '@/search/LockPlaceButton';
import { clampYear } from '@/timeline/years';
import { MapAttribution } from './MapAttribution';
import { ScsInset } from './ScsInset';
import { SubYearBadges } from './SubYearBadges';
import { TerritoryLegend } from './TerritoryLegend';
import { AdminSelectionCard } from './AdminSelectionCard';
import { CapitalLabels } from './CapitalLabels';
import { capitalHoverLines, visibleCapitals } from './capital-display';
import { hiddenPieceIds, loadHandPieceClip } from './hand-piece-clip';
import {
  HATCH_BORROW_IMAGE,
  HATCH_MISSING_IMAGE,
  HATCH_TRIBAL_IMAGE,
  hatchImage,
  loadTerritoryIndex,
  paintedRegimes,
  setTerritoryYear,
  withTerritory,
  type TerritoryIndex,
} from './territory';
import {
  ADMIN_LAYER_IDS,
  ADMIN_UNITS_SOURCE_ID,
  adminHitLayerIds,
  applyAdminLod,
  detectMissingAdminLevels,
  setAdminYear,
  withAdminUnits,
  type AdminLodVisibility,
} from './admin-units';
import { visibleAdminLabels } from './admin-labels';
import { AdminUnitLabels } from './AdminUnitLabels';
import {
  buildSelectionFromHits,
  selectionItemFromHit,
  drillSelection,
  hitFromFeatureProps,
  isReselectSameUnit,
  resolveUnitFeatureFid,
  rollUpSelection,
  sourceLayerForLevel,
  type AdminFeatureHit,
  type AdminSelectionState,
} from './admin-selection';
import { loadUnitIndex, type UnitIndex } from './unit-index';
import { basemapStyle, visibleDatasetIds } from './style';
import {
  parseModeParam,
  parseViewParams,
  parseYearParam,
  replaceEntityInLocation,
  replaceYearInLocation,
  YEAR_RANGE,
} from './url';
import { parseTerrainParam, replaceTerrainInLocation, replaceViewInLocation } from './url-deferred';
import { shouldShowScsInset, viewportBounds } from './viewport';
import { exposeMapForTests, presentFinalFrame, sharePmtilesArchives } from './maplibre-setup';
import { measureFirstFrameMs, TerrainControl, TerrainController } from './terrain';
import {
  ProfileControl,
  formatProfileParam,
  parseProfileParam,
  pointAtFraction,
  replaceProfileInLocation,
  type LngLat,
  type ProfileSeries,
} from './profile';
import { parsePassSelParam, parsePitchParam } from './passes';
import type { WallNarrative } from './walls';
import type { Campaign } from './campaigns';
import type { StoryGeomFeature, StoryHighlightSpec } from './story-layers';
import type { Observation } from '../../schema/types';
function parseObservationsPayload(raw: unknown): Observation[] {
  if (Array.isArray(raw)) return raw as Observation[];
  if (
    raw &&
    typeof raw === 'object' &&
    Array.isArray((raw as { observations?: unknown }).observations)
  ) {
    return (raw as { observations: Observation[] }).observations;
  }
  return [];
}
import type { HukouLayerMode } from './hukou/model';
const LazyHukouLayerController = createRetryableLazy(() => import('./hukou/HukouLayerController'));
const WallJinPanel = createRetryableLazy(() =>
  import('./walls/panel').then((m) => ({ default: m.WallJinPanel })),
);
const CampaignPanel = createRetryableLazy(() =>
  import('./campaigns/panel').then((m) => ({ default: m.CampaignPanel })),
);
const LazyCaoyunLayerController = createRetryableLazy(
  () => import('./caoyun/CaoyunLayerController'),
);

import 'maplibre-gl/dist/maplibre-gl.css';
import './map.css';

type MapViewState = {
  center: [number, number];
  zoom: number;
  width: number;
  height: number;
};

export function MapView() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const hiddenRef = useRef<string[]>([]);
  const capitalsRef = useRef<TerritoryIndex['capitals']>([]);
  const [map, setMap] = useState<maplibregl.Map | null>(null);
  const [terrainController, setTerrainController] = useState<TerrainController | null>(null);
  const [terrainTick, setTerrainTick] = useState(0);
  /** True after DESIGN §10 first-frame heuristic has run (profile must wait). */
  const [firstFrameSettled, setFirstFrameSettled] = useState(false);
  const [wallNarratives, setWallNarratives] = useState<WallNarrative[]>([]);
  const [selectedWall, setSelectedWall] = useState<WallNarrative | null>(null);
  const [wallsOnMap, setWallsOnMap] = useState(false);
  const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null);
  const [hukouEnabled, setHukouEnabledRaw] = useState(
    () => new URLSearchParams(window.location.search).get('hukou') === '1',
  );
  const [hukouEverEnabled, setHukouEverEnabled] = useState(hukouEnabled);
  const [hukouAttempt, setHukouAttempt] = useState(0);
  const setHukouEnabled = useCallback((next: boolean | ((prev: boolean) => boolean)) => {
    setHukouEnabledRaw((prev) => {
      const val = typeof next === 'function' ? next(prev) : next;
      if (val) {
        setHukouEverEnabled(true);
        setHukouAttempt((n) => n + 1);
      }
      return val;
    });
  }, []);
  const [hukouMode, setHukouMode] = useState<HukouLayerMode>(() =>
    new URLSearchParams(window.location.search).get('hukouMode') === 'kou-per-hu'
      ? 'kou-per-hu'
      : 'households',
  );
  const [caoyunEnabled, setCaoyunEnabledRaw] = useState(
    () => new URLSearchParams(window.location.search).get('caoyun') === '1',
  );
  const [caoyunEverEnabled, setCaoyunEverEnabled] = useState(caoyunEnabled);
  const [caoyunAttempt, setCaoyunAttempt] = useState(0);
  const setCaoyunEnabled = useCallback((next: boolean | ((prev: boolean) => boolean)) => {
    setCaoyunEnabledRaw((prev) => {
      const val = typeof next === 'function' ? next(prev) : next;
      if (val) {
        setCaoyunEverEnabled(true);
        setCaoyunAttempt((n) => n + 1);
      }
      return val;
    });
  }, []);
  const [caoyunDetailOpen, setCaoyunDetailOpen] = useState(false);
  const [econObservations, setEconObservations] = useState<Observation[]>([]);

  const [profileActive, setProfileActive] = useState(() => {
    if ((parseProfileParam(window.location.search)?.length ?? 0) >= 2) return true;
    return Boolean(parsePassSelParam(window.location.search));
  });
  const [profileVertices, setProfileVertices] = useState<LngLat[]>(
    () => parseProfileParam(window.location.search) ?? [],
  );
  const passSelAppliedRef = useRef<string | null>(null);
  const [profileSeries, setProfileSeries] = useState<ProfileSeries | null>(null);
  const [profileHoverT, setProfileHoverT] = useState<number | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);
  const [selectedPass, setSelectedPass] = useState<{ id: string; name: string } | null>(null);
  const [activeStoryGeomIds, setActiveStoryGeomIds] = useState<string[]>([]);
  const [profileError, setProfileError] = useState<string | null>(null);
  const profileActiveRef = useRef(false);
  const profileMarkerRef = useRef<maplibregl.Marker | null>(null);
  const profileSampleKeyRef = useRef<string>('');
  const [view, setView] = useState<MapViewState>(() => ({
    ...parseViewParams(window.location.search),
    width: 0,
    height: 0,
  }));
  const initialViewRef = useRef(view);
  const [index, setIndex] = useState<TerritoryIndex | null>(null);
  const [year, setYearState] = useState(() => parseYearParam(window.location.search));
  const yearRef = useRef(year);
  const unitIndexRef = useRef<UnitIndex | null>(null);
  const [unitIndex, setUnitIndex] = useState<UnitIndex | null>(null);
  const selectionRef = useRef<AdminSelectionState | null>(null);
  const hoverFidRef = useRef<{ source: string; sourceLayer: string; id: string | number } | null>(
    null,
  );
  const [selection, setSelection] = useState<AdminSelectionState | null>(null);
  const [lodInfo, setLodInfo] = useState<AdminLodVisibility>({ level: 'regime', legendHint: null });
  const lockPlace = useMapCommands((s) => s.lockPlace);
  const modernPlaceId = useMapCommands((s) => s.modernPlaceId);
  const storyHighlight = useMapCommands((s) => s.storyHighlight);
  const compareGhostYear = useMapCommands((s) => s.compareGhostYear);
  const storyGeomsRef = useRef<StoryGeomFeature[] | null>(null);
  const storyHighlightRef = useRef<StoryHighlightSpec | null>(null);
  const lockPlaceRef = useRef(lockPlace);
  useEffect(() => {
    lockPlaceRef.current = lockPlace;
  }, [lockPlace]);
  useEffect(() => {
    if (!lockPlace) return;
    if (useMapCommands.getState().lockedAdminLevel) return;
    const level = lodInfo.level === 'regime' ? 'regime' : lodInfo.level;
    useMapCommands.getState().setLockedAdminLevel(level);
  }, [lockPlace, lodInfo.level]);
  const lockedAdminLevel = useMapCommands((s) => s.lockedAdminLevel);
  const lockedAdminLevelRef = useRef(lockedAdminLevel);
  useEffect(() => {
    lockedAdminLevelRef.current = lockedAdminLevel;
  }, [lockedAdminLevel]);
  const openEntityPanel = useEntityPanel((s) => s.openEntity);
  const openDetail = useCallback(
    (unitId: string) => {
      openEntityPanel(unitId);
      replaceEntityInLocation(unitId);
    },
    [openEntityPanel],
  );
  const openDetailRef = useRef(openDetail);
  useEffect(() => {
    openDetailRef.current = openDetail;
  }, [openDetail]);
  const lodRef = useRef<AdminLodVisibility>({ level: 'regime', legendHint: null });
  const adminSourceReadyRef = useRef(false);
  const refreshLodRef = useRef<(() => void) | null>(null);

  const baseHref = useMemo(
    () => new URL(import.meta.env.BASE_URL, window.location.origin).href,
    [],
  );
  const applyYear = useCallback((next: number, writeUrl: boolean) => {
    const clamped = clampYear(next, YEAR_RANGE[0], YEAR_RANGE[1]);
    yearRef.current = clamped;
    setYearState(clamped);
    // Compare mode owns t/tB in the URL (DESIGN §3.9); map year follows B without clobbering A.
    if (writeUrl && parseModeParam(window.location.search) !== 'compare') {
      replaceYearInLocation(clamped);
    }
    const current = mapRef.current;
    if (current) {
      setTerritoryYear(current, clamped, hiddenRef.current, capitalsRef.current);
      setAdminYear(current, clamped);
    }
  }, []);

  const setYear = useCallback(
    (next: number) => {
      applyYear(next, true);
    },
    [applyYear],
  );

  const baseStyle = useMemo(() => basemapStyle(baseHref), [baseHref]);
  // Attribution / inset do not depend on the year filter, only on zoom.
  // Style is created once so changing the year only re-filters, and does not remount the map.
  const [style] = useState(() => {
    const t0 = parseYearParam(window.location.search);
    const withTerr = withTerritory(baseStyle, baseHref, t0);
    const built = withAdminUnits(withTerr, baseHref, t0);
    sharePmtilesArchives(built);
    return built;
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateSize = () => {
      const width = container.clientWidth;
      const height = container.clientHeight;
      setView((previous) =>
        previous.width === width && previous.height === height
          ? previous
          : { ...previous, width, height },
      );
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let created: maplibregl.Map | null = null;
    let stopPresent: (() => void) | undefined;
    const { center, zoom } = initialViewRef.current;
    try {
      created = new maplibregl.Map({
        container,
        style,
        center,
        zoom,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
      });
      stopPresent = presentFinalFrame(created);
      exposeMapForTests('main', created);
      mapRef.current = created;
      setMap(created);

      const bootTerrain = () => {
        const ctrl = new TerrainController(created!, {
          appOrigin: window.location.origin,
          baseUrl: import.meta.env.BASE_URL,
        });
        setTerrainController(ctrl);
        (window as Window & { __chmTerrain?: TerrainController }).__chmTerrain = ctrl;
        // DESIGN §10: one adjacent rAF pair after load / WebGL up — not idle wall time.
        // Measure before enable()/setTerrain so DEM cost cannot inflate the sample (TR-172 race).
        void measureFirstFrameMs().then(async (ms) => {
          ctrl.markFirstFrame(ms);
          setFirstFrameSettled(true);
          setTerrainTick((value) => value + 1);
          if (
            shouldDefaultEnable3dTerrain({
              mobile: isMobileViewport(window.innerWidth),
              urlTerrainParam: parseTerrainParam(window.location.search),
            })
          ) {
            await ctrl.enable();
            setTerrainTick((value) => value + 1);
          }
        });
      };
      if (created!.loaded()) bootTerrain();
      else created!.once('load', bootTerrain);

      const activeMap = created;
      activeMap.on('styleimagemissing', (event) => {
        const kind =
          event.id === HATCH_MISSING_IMAGE
            ? 'missing'
            : event.id === HATCH_TRIBAL_IMAGE
              ? 'tribal'
              : event.id === HATCH_BORROW_IMAGE
                ? 'borrow'
                : undefined;
        if (kind === undefined) return;
        if (activeMap.hasImage(event.id)) return;
        activeMap.addImage(event.id, hatchImage(kind));
      });

      const syncView = () => {
        const current = mapRef.current;
        if (!current) return;
        const mapCenter = current.getCenter();
        const next = {
          center: [mapCenter.lng, mapCenter.lat] as [number, number],
          zoom: current.getZoom(),
        };
        setView((previous) => ({ ...previous, ...next }));
        return next;
      };

      created.on('move', () => {
        syncView();
      });
      created.on('moveend', () => {
        const next = syncView();
        if (next) replaceViewInLocation(next);
      });

      created.on('error', (event) => {
        container.dataset.mapError = String(event.error?.message ?? 'error');
      });
    } catch {
      container.dataset.mapState = 'no-webgl';
    }

    return () => {
      stopPresent?.();
      exposeMapForTests('main', null);
      setTerrainController(null);
      setFirstFrameSettled(false);
      delete (window as Window & { __chmTerrain?: TerrainController }).__chmTerrain;
      created?.remove();
      mapRef.current = null;
      setMap(null);
    };
  }, [style]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const loaded = await loadTerritoryIndex(baseHref);
      if (cancelled) return;
      capitalsRef.current = loaded?.capitals ?? [];
      setIndex(loaded);
      useShortcuts
        .getState()
        .setKeyframeYears(loaded ? extractTerritoryKeyframeYears(loaded.pieces) : []);
      const clip = await loadHandPieceClip(baseHref, loaded?.pieces.length ?? 0);
      if (cancelled) return;
      hiddenRef.current = hiddenPieceIds(clip);
      const units = await loadUnitIndex(baseHref);
      if (cancelled) return;
      unitIndexRef.current = units;
      setUnitIndex(units);
      const current = mapRef.current;
      if (!current) return;
      const apply = () => {
        if (cancelled) return;
        setTerritoryYear(current, yearRef.current, hiddenRef.current, capitalsRef.current);
        setAdminYear(current, yearRef.current);
        const ready = adminSourceReadyRef.current;
        const missing = detectMissingAdminLevels(unitIndexRef.current, yearRef.current, {
          sourceReady: ready,
        });
        const nextLod = applyAdminLod(
          current,
          current.getZoom(),
          lockPlaceRef.current && lockedAdminLevelRef.current
            ? lockedAdminLevelRef.current
            : 'auto',
          missing,
        );
        setLodInfo(nextLod);
      };
      if (current.isStyleLoaded()) apply();
      else current.once('load', apply);
    })();
    return () => {
      cancelled = true;
    };
  }, [baseHref]);

  useEffect(() => {
    lodRef.current = lodInfo;
  }, [lodInfo]);

  // TR-96：悬停 / 点击都城点显示时称、「今址近似」与今地名备注。
  useEffect(() => {
    if (!terrainController) return;
    const syncOffline = () => {
      terrainController.setOfflineMode(navigator.onLine === false);
      setTerrainTick((value) => value + 1);
    };
    syncOffline();
    window.addEventListener('online', syncOffline);
    window.addEventListener('offline', syncOffline);
    return () => {
      window.removeEventListener('online', syncOffline);
      window.removeEventListener('offline', syncOffline);
    };
  }, [terrainController]);

  useEffect(() => {
    if (!map) return;
    const popup = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      className: 'capital-popup',
      offset: 8,
    });
    const show = (event: maplibregl.MapLayerMouseEvent) => {
      const id: unknown = event.features?.[0]?.properties?.id;
      if (typeof id !== 'string') return;
      const capital = capitalsRef.current.find((item) => item.id === id);
      if (!capital || typeof capital.lng !== 'number' || typeof capital.lat !== 'number') return;
      const node = document.createElement('div');
      node.dataset.testid = 'capital-popup';
      node.dataset.capitalId = capital.id;
      for (const line of capitalHoverLines(capital, yearRef.current)) {
        const row = document.createElement('div');
        row.textContent = line;
        node.appendChild(row);
      }
      popup.setLngLat([capital.lng, capital.lat]).setDOMContent(node).addTo(map);
      map.getCanvas().style.cursor = 'pointer';
    };
    const hide = () => {
      popup.remove();
      map.getCanvas().style.cursor = '';
    };
    map.on('mousemove', 'territory-capital', show);
    map.on('click', 'territory-capital', show);
    map.on('mouseleave', 'territory-capital', hide);
    return () => {
      map.off('mousemove', 'territory-capital', show);
      map.off('click', 'territory-capital', show);
      map.off('mouseleave', 'territory-capital', hide);
      popup.remove();
    };
  }, [map]);

  // TR-153 / M2 2.6：admin units LOD + hover/selected + 选择卡上卷/下钻 + 标注。
  useEffect(() => {
    if (!map) return;

    const clearHover = () => {
      const prev = hoverFidRef.current;
      if (prev) {
        try {
          map.setFeatureState(
            { source: prev.source, sourceLayer: prev.sourceLayer, id: prev.id },
            { hover: false },
          );
        } catch {
          /* feature may have left the viewport */
        }
        hoverFidRef.current = null;
      }
      map.getCanvas().style.cursor = '';
    };

    const setSelectedState = (
      next: AdminSelectionState | null,
      previous: AdminSelectionState | null,
    ) => {
      const clearItem = (item: { fid: string | number | null; level: string } | undefined) => {
        if (!item || item.fid == null) return;
        const sourceLayer = sourceLayerForLevel(item.level);
        try {
          map.setFeatureState(
            { source: 'admin-units', sourceLayer, id: item.fid },
            { selected: false },
          );
        } catch {
          /* ignore */
        }
      };
      const prevActive = previous?.items[previous.activeIndex];
      clearItem(prevActive);
      const active = next?.items[next.activeIndex];
      if (active && active.fid != null) {
        const sourceLayer = sourceLayerForLevel(active.level);
        try {
          map.setFeatureState(
            { source: 'admin-units', sourceLayer, id: active.fid },
            { selected: true },
          );
        } catch {
          /* ignore */
        }
      }
    };

    const updateSelection = (next: AdminSelectionState | null) => {
      setSelectedState(next, selectionRef.current);
      selectionRef.current = next;
      setSelection(next);
    };

    const lookupUnitFid = (unitId: string, level: string): number | string | null => {
      const sourceLayer = sourceLayerForLevel(level);
      try {
        const feats = map.querySourceFeatures('admin-units', {
          sourceLayer,
          filter: ['==', ['get', 'unitId'], unitId],
        });
        return resolveUnitFeatureFid(
          feats as { id?: unknown; properties?: Record<string, unknown> | null }[],
          unitId,
          yearRef.current,
        );
      } catch {
        return null;
      }
    };

    const collectHits = (point: maplibregl.PointLike): AdminFeatureHit[] => {
      const layers = adminHitLayerIds(lodRef.current.level).filter((id) => map.getLayer(id));
      if (layers.length === 0) return [];
      const feats = map.queryRenderedFeatures(point, { layers });
      const hits: AdminFeatureHit[] = [];
      for (const f of feats) {
        const hit = hitFromFeatureProps(
          f.properties as Record<string, unknown>,
          f.sourceLayer ?? undefined,
          f.id,
        );
        if (hit) hits.push(hit);
      }
      return hits;
    };

    const refreshLod = () => {
      const missing = detectMissingAdminLevels(unitIndexRef.current, yearRef.current, {
        sourceReady: adminSourceReadyRef.current,
      });
      const nextLod = applyAdminLod(
        map,
        map.getZoom(),
        lockPlaceRef.current && lockedAdminLevelRef.current ? lockedAdminLevelRef.current : 'auto',
        missing,
      );
      setLodInfo((prev) =>
        prev.level === nextLod.level && prev.legendHint === nextLod.legendHint ? prev : nextLod,
      );
    };

    refreshLodRef.current = refreshLod;
    const onMove = refreshLod;

    const markSourceReady = () => {
      if (adminSourceReadyRef.current) return;
      const src = map.getSource(ADMIN_UNITS_SOURCE_ID) as { loaded?: () => boolean } | undefined;
      if (src && typeof src.loaded === 'function' && !src.loaded()) return;
      adminSourceReadyRef.current = true;
      refreshLod();
    };

    const onMouseMove = (event: maplibregl.MapLayerMouseEvent) => {
      const layers = adminHitLayerIds(lodRef.current.level).filter((id) => map.getLayer(id));
      if (layers.length === 0) return;
      const feats = map.queryRenderedFeatures(event.point, { layers });
      const top = feats[0];
      const id = top?.id;
      const sourceLayer = top?.sourceLayer;
      if (top == null || id == null || !sourceLayer) {
        clearHover();
        return;
      }
      const prev = hoverFidRef.current;
      if (prev && (prev.id !== id || prev.sourceLayer !== sourceLayer)) {
        clearHover();
      }
      hoverFidRef.current = { source: 'admin-units', sourceLayer, id };
      map.setFeatureState({ source: 'admin-units', sourceLayer, id }, { hover: true });
      map.getCanvas().style.cursor = 'pointer';
    };

    const onMouseLeave = () => clearHover();

    const onClick = (event: maplibregl.MapMouseEvent & { originalEvent: MouseEvent }) => {
      if (profileActiveRef.current) {
        const { lng, lat } = event.lngLat;
        setProfileVertices((prev) => [...prev, { lng, lat }]);
        return;
      }
      // 锁定地区：地图点选不改选择（拖年份只看该地）；搜索/树仍可通过 focusUnit 改选。
      if (lockPlaceRef.current) return;
      const hits = collectHits(event.point);
      if (hits.length === 0) {
        updateSelection(null);
        return;
      }
      const top = hits[0]!;
      if (event.originalEvent.altKey) {
        updateSelection(
          drillSelection(hits, selectionRef.current, unitIndexRef.current, yearRef.current),
        );
        return;
      }
      if (isReselectSameUnit(selectionRef.current, top)) {
        const preview = rollUpSelection(
          selectionRef.current!,
          unitIndexRef.current,
          yearRef.current,
          null,
        );
        if (!preview) {
          updateSelection(selectionRef.current);
          return;
        }
        const parentItem = preview.items[0]!;
        const fid = lookupUnitFid(parentItem.unitId, parentItem.level);
        updateSelection(
          rollUpSelection(selectionRef.current!, unitIndexRef.current, yearRef.current, fid) ??
            selectionRef.current,
        );
        return;
      }
      updateSelection(buildSelectionFromHits(hits, unitIndexRef.current));
    };

    map.on('move', onMove);
    map.on('zoom', onMove);
    map.on('idle', markSourceReady);
    map.on('sourcedata', markSourceReady);
    for (const id of ADMIN_LAYER_IDS) {
      if (!map.getLayer(id)) continue;
      map.on('mousemove', id, onMouseMove);
      map.on('mouseleave', id, onMouseLeave);
    }
    map.on('click', onClick);
    const onDblClick = (event: maplibregl.MapMouseEvent) => {
      const hits = collectHits(event.point);
      const built = buildSelectionFromHits(hits, unitIndexRef.current);
      const item = built?.items[built.activeIndex];
      if (!item) return;
      // Opening 详情 must not also trigger MapLibre double-click zoom.
      event.preventDefault();
      event.originalEvent.preventDefault();
      openDetailRef.current(item.unitId);
    };
    map.on('dblclick', onDblClick);
    onMove();

    return () => {
      map.off('move', onMove);
      map.off('zoom', onMove);
      map.off('idle', markSourceReady);
      map.off('sourcedata', markSourceReady);
      for (const id of ADMIN_LAYER_IDS) {
        map.off('mousemove', id, onMouseMove);
        map.off('mouseleave', id, onMouseLeave);
      }
      map.off('click', onClick);
      map.off('dblclick', onDblClick);
      clearHover();
      refreshLodRef.current = null;
    };
  }, [map]);

  useEffect(() => {
    if (adminSourceReadyRef.current) refreshLodRef.current?.();
  }, [map, lockPlace, lockedAdminLevel]);

  // TR-97 / M2 2.9：跳年、飞视野、搜索/树 focusUnit；lockPlace 时跳年不改相机。
  useEffect(
    () =>
      subscribeMapCommands((command) => {
        // TR-230：订阅建立前已发出的命令（懒加载期间的早期点击）在此补执行。
        if (command.year !== undefined) applyYear(command.year, true);
        const current = mapRef.current;
        const locked = lockPlaceRef.current;
        if (command.camera && current && !locked) {
          current.flyTo({
            center: command.camera.center,
            zoom: command.camera.zoom,
            duration: 1200,
          });
        }
        if (command.focusUnit) {
          const { unitId, flyTo, modernPlaceId } = command.focusUnit;
          openDetailRef.current(unitId);
          if (modernPlaceId !== undefined) {
            useMapCommands.getState().setModernPlaceId(modernPlaceId);
          }
          const u = unitIndexRef.current?.units[unitId];
          const item = selectionItemFromHit(
            {
              fid: u ? `focus:${unitId}` : unitId,
              unitId,
              level: u?.level ?? 'county',
              placeId: u?.placeId ?? null,
            },
            unitIndexRef.current,
          );
          const next = { items: [item], activeIndex: 0 };
          selectionRef.current = next;
          setSelection(next);
          if (flyTo && current && !locked) {
            current.flyTo({
              center: flyTo.center,
              zoom: flyTo.zoom ?? 8,
              duration: 1000,
            });
          }
        }
      }),
    [applyYear],
  );

  useEffect(() => {
    useMapCommands.getState().reportYear(year);
  }, [year]);

  // TR-180 / DESIGN §3.6 hover broadcast：图表坞悬停本地地名序列 → 地图轻高亮同名政区。
  // 用独立的 feature-state chartHover，不改动指针 hover（hoverFidRef）逻辑。
  const chartHoverId = useChartDock((s) => s.hoverEntityId);
  useEffect(() => {
    if (!index) return;
    const list = paintedRegimes(index, year).map((r) => ({ id: r.regimeId, name: r.name }));
    useTableViews.getState().setPaintedRegimes(list);
  }, [index, year]);
  const chartHoverTargetsRef = useRef<FeatureStateTarget[]>([]);
  useEffect(() => {
    if (!map) return;
    if (!chartHoverId && chartHoverTargetsRef.current.length === 0) return;
    let cancelled = false;
    const apply = () => {
      void import('@/charts/hover-broadcast')
        .then(({ syncChartHoverFeatureState, unitsForHoverPlace }) => {
          if (cancelled) return;
          const matches = unitsForHoverPlace(unitIndex?.units, chartHoverId, yearRef.current);
          const next: FeatureStateTarget[] = [];
          for (const m of matches) {
            const sourceLayer = sourceLayerForLevel(m.level);
            try {
              const feats = map.querySourceFeatures('admin-units', {
                sourceLayer,
                filter: ['==', ['get', 'unitId'], m.unitId],
              });
              const fid = resolveUnitFeatureFid(
                feats as { id?: unknown; properties?: Record<string, unknown> | null }[],
                m.unitId,
                yearRef.current,
              );
              if (fid != null) next.push({ source: 'admin-units', sourceLayer, id: fid });
            } catch {
              /* source not ready */
            }
          }
          chartHoverTargetsRef.current = syncChartHoverFeatureState(
            map,
            chartHoverTargetsRef.current,
            next,
          );
        })
        .catch(() => {
          /* optional chart-hover highlight; skip on chunk load failure */
        });
    };
    apply();
    // Tiles may load after the hover starts; retry when the admin source settles.
    const onSourceData = (event: maplibregl.MapSourceDataEvent) => {
      if (event.sourceId === 'admin-units' && event.isSourceLoaded) apply();
    };
    if (chartHoverId) map.on('sourcedata', onSourceData);
    return () => {
      cancelled = true;
      map.off('sourcedata', onSourceData);
    };
  }, [map, chartHoverId, year, unitIndex]);

  // TR-167 / M3 3.4：水系与运河几何 + story feature-state 高亮/降亮。
  useEffect(() => {
    if (!map) return;
    let cancelled = false;
    const baseHref = new URL(import.meta.env.BASE_URL, window.location.origin).href;
    void import('./story-layers')
      .then(
        ({ applyStoryFeatureStates, filterStoryGeomsByYear, loadStoryGeoms, setStoryGeomData }) => {
          if (cancelled) return;
          const sync = (features: StoryGeomFeature[]) => {
            if (cancelled) return;
            const active = filterStoryGeomsByYear(features, yearRef.current);
            setActiveStoryGeomIds(active.map((f) => f.properties.id));
            setStoryGeomData(map, active);
            applyStoryFeatureStates(map, storyHighlightRef.current, null);
          };
          if (storyGeomsRef.current) {
            sync(storyGeomsRef.current);
            return;
          }
          void loadStoryGeoms(baseHref)
            .then((features) => {
              storyGeomsRef.current = features;
              sync(features);
            })
            .catch(() => {
              /* story-geoms.json is a build artifact; honest empty until built */
            });
        },
      )
      .catch(() => {
        /* offline or transient chunk load failure: keep base map usable */
      });
    return () => {
      cancelled = true;
    };
  }, [map, year]);

  useEffect(() => {
    if (!map) return;
    const previous = storyHighlightRef.current;
    storyHighlightRef.current = storyHighlight;
    if (!storyHighlight && !previous) return;
    let cancelled = false;
    void import('./story-layers')
      .then(({ applyStoryFeatureStates }) => {
        if (!cancelled) applyStoryFeatureStates(map, storyHighlight, previous);
      })
      .catch(() => {
        /* offline or transient chunk load failure: keep base map usable */
      });
    return () => {
      cancelled = true;
    };
  }, [map, storyHighlight]);

  // TR-168 ghost: A-year admin/territory dashes on B-year map.
  useEffect(() => {
    if (!map) return;
    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      if (!map.isStyleLoaded()) {
        map.once('idle', run);
        return;
      }
      if (compareGhostYear == null && !map.getLayer('compare-ghost-territory-line')) return;
      void import('./compare-ghost-layers')
        .then(({ setCompareGhostYear }) => {
          if (!cancelled) setCompareGhostYear(map, compareGhostYear);
        })
        .catch(() => {
          // Offline or transient chunk load failure: skip ghost overlay cleanly.
        });
    };
    if (map.isStyleLoaded()) run();
    else {
      map.once('load', run);
      map.once('idle', run);
    }
    return () => {
      cancelled = true;
      map.off('load', run);
      map.off('idle', run);
    };
  }, [map, compareGhostYear]);

  // M2 2.9 — grey dashed 今界 when modernPlaceId has a sourced ADM2 shapeId.
  useEffect(() => {
    if (!map) return;
    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      if (!map.isStyleLoaded()) {
        map.once('idle', run);
        return;
      }
      if (!modernPlaceId && !map.getSource('modern-outline')) return;
      void import('./modern-outline-layer')
        .then((m) => {
          if (cancelled) return;
          m.ensureModernOutlineLayer(map);
          return m.applyModernPlaceOutline(map, baseHref, modernPlaceId);
        })
        .catch(() => {
          /* optional modern outline overlay; skip on chunk/network failure */
        });
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [map, modernPlaceId, baseHref]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!params.has('t')) replaceYearInLocation(yearRef.current);
  }, []);

  useEffect(() => {
    const onPop = () => {
      applyYear(parseYearParam(window.location.search), false);
      const next = parseViewParams(window.location.search);
      const current = mapRef.current;
      if (current) {
        current.jumpTo({ center: next.center, zoom: next.zoom });
      } else {
        setView((previous) => ({ ...previous, ...next }));
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [applyYear]);

  const capitals = useMemo(
    () => (index === null ? [] : visibleCapitals(index, year)),
    [index, year],
  );

  const adminLabels = useMemo(
    () => visibleAdminLabels(unitIndex, year, lodInfo.level),
    [unitIndex, year, lodInfo.level],
  );

  const { center, zoom, width, height } = view;
  const insetVisible = shouldShowScsInset(viewportBounds(center, zoom, width, height));
  void terrainTick;
  const terrainEnabled = terrainController?.getState().enabled ?? false;

  // Profile line layers + URL sync + elevation sample.
  // Retries on load/styledata until style + source exist (cold ?profile=).
  // Resamples when terrain becomes live. Idle only samples — never setData —
  // so we do not loop map idle. Skip all work when the tool is idle and empty
  // (keeps 4.1 first-frame ≤50 ms for dem-fallback).
  useEffect(() => {
    if (!map) return;
    // Wait for §10 first-frame measure so URL ?profile= restore cannot inflate rAF cost.
    if (!firstFrameSettled) return;
    const wantsProfile =
      profileActive || profileVertices.length > 0 || Boolean(map.getSource('chm-profile-line'));
    if (!wantsProfile) return;

    let cancelled = false;
    let layersOk = false;
    let lastGeomKey: string | null = null;
    let inflight = 0;

    const ensureLayers = (): boolean => {
      if (!map.isStyleLoaded()) return false;
      if (!map.getSource('chm-profile-line')) {
        map.addSource('chm-profile-line', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        });
      }
      if (!map.getLayer('chm-profile-line-layer')) {
        map.addLayer({
          id: 'chm-profile-line-layer',
          type: 'line',
          source: 'chm-profile-line',
          paint: {
            'line-color': '#0f766e',
            'line-width': 3,
            'line-opacity': 0.9,
          },
        });
      }
      if (!map.getLayer('chm-profile-points-layer')) {
        map.addLayer({
          id: 'chm-profile-points-layer',
          type: 'circle',
          source: 'chm-profile-line',
          filter: ['==', ['get', 'kind'], 'vertex'],
          paint: {
            'circle-radius': 5,
            'circle-color': '#0f766e',
            'circle-stroke-width': 1,
            'circle-stroke-color': '#fff',
          },
        });
      }
      layersOk = Boolean(map.getSource('chm-profile-line'));
      return layersOk;
    };

    const syncGeometry = (): void => {
      const source = map.getSource('chm-profile-line') as maplibregl.GeoJSONSource | undefined;
      if (!source) return;
      const geomKey = profileVertices.length === 0 ? '' : formatProfileParam(profileVertices);
      if (geomKey === lastGeomKey) return;
      lastGeomKey = geomKey;
      const features: GeoJSON.Feature[] = [];
      if (profileVertices.length >= 2) {
        features.push({
          type: 'Feature',
          properties: { kind: 'line' },
          geometry: {
            type: 'LineString',
            coordinates: profileVertices.map((p) => [p.lng, p.lat] as [number, number]),
          },
        });
      }
      for (const p of profileVertices) {
        features.push({
          type: 'Feature',
          properties: { kind: 'vertex' },
          geometry: { type: 'Point', coordinates: [p.lng, p.lat] as [number, number] },
        });
      }
      source.setData({ type: 'FeatureCollection', features } as GeoJSON.FeatureCollection);
      if (profileVertices.length >= 2) replaceProfileInLocation(profileVertices);
      else if (profileVertices.length === 0) replaceProfileInLocation(null);
    };

    const maybeSample = (): void => {
      if (profileVertices.length < 2) {
        if (profileSampleKeyRef.current === '') return;
        profileSampleKeyRef.current = '';
        queueMicrotask(() => {
          if (cancelled) return;
          setProfileSeries(null);
          setProfileBusy(false);
          setProfileError(null);
        });
        return;
      }
      const terrainLive = Boolean(map.getTerrain());
      const sampleKey = `${formatProfileParam(profileVertices)}|terrain:${terrainLive ? 1 : 0}|enabled:${terrainEnabled ? 1 : 0}`;
      if (sampleKey === profileSampleKeyRef.current) return;
      profileSampleKeyRef.current = sampleKey;
      const ticket = ++inflight;
      setProfileBusy(true);
      setProfileError(null);
      void import('./profile/sample')
        .then(({ sampleElevationProfile }) => sampleElevationProfile(map, profileVertices))
        .then((series) => {
          if (cancelled || ticket !== inflight) return;
          if (!series || series.samples.length < 2) {
            profileSampleKeyRef.current = '';
            setProfileSeries(null);
            setProfileBusy(false);
            setProfileError('未能取得高程（示意）。可开启 3D 地形后重试。');
            return;
          }
          setProfileSeries(series);
          setProfileBusy(false);
          setProfileError(null);
        })
        .catch((error: unknown) => {
          if (cancelled || ticket !== inflight) return;
          profileSampleKeyRef.current = '';
          setProfileBusy(false);
          setProfileSeries(null);
          setProfileError(error instanceof Error ? error.message : String(error));
        });
    };

    const boot = (): void => {
      if (cancelled) return;
      if (!ensureLayers()) return;
      syncGeometry();
      maybeSample();
    };

    boot();
    map.on('load', boot);
    map.on('styledata', boot);
    const onIdle = (): void => {
      if (cancelled || !layersOk) return;
      maybeSample();
    };
    map.on('idle', onIdle);
    const pollId = window.setInterval(() => {
      if (cancelled || layersOk) {
        window.clearInterval(pollId);
        return;
      }
      boot();
    }, 200);

    return () => {
      cancelled = true;
      map.off('load', boot);
      map.off('styledata', boot);
      map.off('idle', onIdle);
      window.clearInterval(pollId);
    };
  }, [map, profileVertices, terrainEnabled, profileActive, firstFrameSettled]);

  // Hover sync: move a marker along the profile line.
  useEffect(() => {
    const current = mapRef.current;
    if (!current) return;
    if (profileHoverT === null || profileVertices.length < 2) {
      profileMarkerRef.current?.remove();
      profileMarkerRef.current = null;
      return;
    }
    const point = pointAtFraction(profileVertices, profileHoverT);
    if (!point) return;
    if (!profileMarkerRef.current) {
      const el = document.createElement('div');
      el.className = 'profile-hover-marker';
      el.dataset.testid = 'profile-hover-marker';
      profileMarkerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat(point)
        .addTo(current);
    } else {
      profileMarkerRef.current.setLngLat(point);
    }
  }, [profileHoverT, profileVertices, map]);

  useEffect(() => {
    if (!terrainController) return;
    // Only poll while a profile is in play — avoid 400ms MapView re-renders on plain 3D.
    if (!profileActive && profileVertices.length < 2) return;
    const id = window.setInterval(() => setTerrainTick((value) => value + 1), 400);
    return () => window.clearInterval(id);
  }, [terrainController, profileActive, profileVertices.length]);

  useEffect(() => {
    profileActiveRef.current = profileActive;
  }, [profileActive]);

  useEffect(() => {
    const w = window as Window & {
      __chmProfile?: {
        vertices: LngLat[];
        busy: boolean;
        error: string | null;
        sampleCount: number;
        method: string | null;
        terrainEnabled: boolean;
        hasTerrain: boolean;
      };
    };
    w.__chmProfile = {
      vertices: profileVertices,
      busy: profileBusy,
      error: profileError,
      sampleCount: profileSeries?.samples.length ?? 0,
      method: profileSeries?.method ?? null,
      terrainEnabled,
      hasTerrain: Boolean(mapRef.current?.getTerrain()),
    };
  }, [profileVertices, profileBusy, profileError, profileSeries, terrainEnabled, terrainTick]);

  // TR-174：`sel=pass:…` → cameraPreset + profileLine（复用 4.2 剖面，不重建 DEM）。
  useEffect(() => {
    if (!map || !firstFrameSettled) return;
    const passId = parsePassSelParam(window.location.search);
    if (!passId) return;
    if (passSelAppliedRef.current === passId && profileVertices.length >= 2) return;
    let cancelled = false;
    void import('./passes')
      .then(({ findPass, loadPasses }) =>
        loadPasses(baseHref).then((passes) => ({ findPass, passes })),
      )
      .then(({ findPass, passes }) => {
        if (cancelled) return;
        const pass = findPass(passes, passId);
        if (!pass) {
          const w = window as Window & { __chmPass?: { id: string; error: string } };
          w.__chmPass = { id: passId, error: 'not-found' };
          return;
        }
        const verts: LngLat[] = pass.profileLine.map(([lng, lat]) => ({ lng, lat }));
        if (verts.length < 2) return;
        passSelAppliedRef.current = passId;
        setSelectedPass({ id: pass.id, name: pass.name });
        setProfileActive(true);
        setProfileVertices(verts);
        replaceProfileInLocation(verts);
        const pitchOverride = parsePitchParam(window.location.search);
        const cam = pass.cameraPreset;
        map.flyTo({
          center: cam.center,
          zoom: cam.zoom,
          pitch: pitchOverride ?? cam.pitch,
          bearing: cam.bearing,
          duration: 1800,
        });
        const w = window as Window & {
          __chmPass?: {
            id: string;
            name: string;
            profileCount: number;
            camera: typeof cam;
          };
        };
        w.__chmPass = {
          id: pass.id,
          name: pass.name,
          profileCount: verts.length,
          camera: cam,
        };
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const w = window as Window & { __chmPass?: { id: string; error: string } };
        w.__chmPass = {
          id: passId,
          error: error instanceof Error ? error.message : String(error),
        };
      });
    return () => {
      cancelled = true;
    };
  }, [map, firstFrameSettled, baseHref, profileVertices.length]);

  const clearProfile = useCallback(() => {
    setProfileVertices([]);
    setProfileSeries(null);
    setProfileHoverT(null);
    setProfileError(null);
    setProfileBusy(false);
    setSelectedPass(null);
    replaceProfileInLocation(null);
    profileMarkerRef.current?.remove();
    profileMarkerRef.current = null;
    const current = mapRef.current;
    if (current?.isStyleLoaded() && current.getSource('chm-profile-line')) {
      (current.getSource('chm-profile-line') as maplibregl.GeoJSONSource).setData({
        type: 'FeatureCollection',
        features: [],
      });
    }
  }, []);

  // M6 6.3: sync map overlay statuses & imperative shortcut handlers into unified shortcuts store.
  useEffect(() => {
    useShortcuts.getState().syncMapOverlays({
      adminSelectionOpen: selection !== null,
      wallPanelOpen: selectedWall !== null,
      campaignPanelOpen: selectedCampaign !== null,
      hukouPanelOpen: hukouEnabled,
      caoyunPanelOpen: caoyunEnabled,
      profileActive: profileActive || profileVertices.length > 0,
    });
  }, [
    selection,
    selectedWall,
    selectedCampaign,
    hukouEnabled,
    caoyunEnabled,
    profileActive,
    profileVertices.length,
  ]);

  useEffect(() => {
    useShortcuts.getState().registerMapHandlers({
      toggleTerrain: () => {
        const ctrl = terrainController;
        if (!ctrl) return;
        void ctrl.toggle().then(() => {
          const enabled = ctrl.getState().enabled;
          setTerrainTick((value) => value + 1);
          replaceTerrainInLocation(enabled);
        });
      },
      toggleProfile: () => setProfileActive((value) => !value),
      clearProfile: () => {
        setProfileActive(false);
        clearProfile();
      },
      closeAdminSelection: () => {
        selectionRef.current = null;
        setSelection(null);
      },
      closeWallPanel: () => setSelectedWall(null),
      closeCampaignPanel: () => {
        setSelectedCampaign(null);
        if (map)
          void import('./campaigns')
            .then(({ syncCampaignGeometry }) => syncCampaignGeometry(map, null))
            .catch(() => {
              /* optional campaign geometry cleanup */
            });
      },
      closeHukouPanel: () => setHukouEnabled(false),
      closeCaoyunPanel: () => {
        setCaoyunEnabled(false);
        setCaoyunDetailOpen(false);
      },
    });
  }, [terrainController, clearProfile, map, setHukouEnabled, setCaoyunEnabled]);

  // TR-175：金界壕 OSM 墙体 + 选中面板（builder/builtFrom/context/remains）。
  useEffect(() => {
    if (!map || !firstFrameSettled) return;
    let cancelled = false;
    let clickBound = false;
    let wallHitLayer = 'walls-jin-hit';
    let onClick: ((ev: maplibregl.MapLayerMouseEvent) => void) | null = null;
    let disposeRetry: (() => void) | null = null;
    void (async () => {
      try {
        const [
          { WALL_HIT_LAYER, ensureWallLayers, findWall, loadWallGeometry, loadWallNarratives },
          { bindWallLayerRetry },
        ] = await Promise.all([import('./walls'), import('./wall-retry')]);
        if (cancelled) return;
        wallHitLayer = WALL_HIT_LAYER;
        onClick = (ev: maplibregl.MapLayerMouseEvent) => {
          const wallId = ev.features?.[0]?.properties?.wallId;
          if (typeof wallId !== 'string') return;
          void loadWallNarratives()
            .then((walls) => {
              if (cancelled) return;
              const hit = findWall(walls, wallId);
              if (hit) setSelectedWall(hit);
            })
            .catch(() => {
              /* wall narrative unavailable */
            });
        };
        const expose = (geom: GeoJSON.FeatureCollection, walls: WallNarrative[]) => {
          const w = window as Window & {
            __chmWalls?: { count: number; periods: string[] };
            __chmSelectWall?: (id: string) => boolean;
          };
          w.__chmWalls = {
            count: geom.features.length,
            periods: [...new Set(walls.map((x) => x.period))],
          };
          w.__chmSelectWall = (id: string) => {
            const hit = findWall(walls, id);
            if (!hit) return false;
            setSelectedWall(hit);
            return true;
          };
        };
        const apply = (geom: GeoJSON.FeatureCollection, walls: WallNarrative[]) => {
          if (cancelled) return;
          if (!map.isStyleLoaded()) return false;
          ensureWallLayers(map, geom);
          setWallNarratives(walls);
          setWallsOnMap(geom.features.length > 0);
          if (!clickBound && onClick) {
            map.on('click', WALL_HIT_LAYER, onClick);
            clickBound = true;
          }
          expose(geom, walls);
          return true;
        };
        const [geom, walls] = await Promise.all([loadWallGeometry(), loadWallNarratives()]);
        if (cancelled) return;
        expose(geom, walls); // e2e can select even before style/layers settle
        if (apply(geom, walls)) return;
        disposeRetry = bindWallLayerRetry(map, () => Boolean(!cancelled && apply(geom, walls)));
      } catch (error) {
        console.warn('walls load failed', error);
      }
    })();
    return () => {
      cancelled = true;
      disposeRetry?.();
      disposeRetry = null;
      try {
        if (clickBound && onClick) map.off('click', wallHitLayer, onClick);
      } catch {
        /* style may have been removed */
      }
    };
  }, [map, firstFrameSettled]);

  // TR-176：`sel=event:…` → 战役面板；有可靠 geom 才画步骤线。
  useEffect(() => {
    if (!map || !firstFrameSettled) return;
    let cancelled = false;
    void (async () => {
      try {
        const {
          campaignYear,
          findCampaign,
          loadCampaigns,
          parseEventSelParam,
          syncCampaignGeometry,
        } = await import('./campaigns');
        if (cancelled) return;
        const eventId = parseEventSelParam(window.location.search);
        const list = await loadCampaigns();
        if (cancelled) return;
        const w = window as Window & {
          __chmCampaigns?: { count: number; ids: string[] };
          __chmSelectCampaign?: (id: string) => boolean;
        };
        w.__chmCampaigns = { count: list.length, ids: list.map((c) => c.id) };
        w.__chmSelectCampaign = (id: string) => {
          const hit = findCampaign(list, id);
          if (!hit) return false;
          setSelectedCampaign(hit);
          setYear(campaignYear(hit));
          if (map.isStyleLoaded()) syncCampaignGeometry(map, hit);
          return true;
        };
        if (!eventId) return;
        const hit = findCampaign(list, eventId);
        if (!hit) {
          w.__chmCampaigns = { count: list.length, ids: list.map((c) => c.id) };
          return;
        }
        setSelectedCampaign(hit);
        setYear(campaignYear(hit));
        // Optional: fly to linked lesson camera if lessons.json available.
        const lesson = hit.tags?.find((t) => t.startsWith('lesson:'))?.slice('lesson:'.length);
        if (lesson) {
          try {
            const res = await fetch(`${import.meta.env.BASE_URL}data/core/lessons.json`);
            if (res.ok) {
              const doc = (await res.json()) as {
                lessons?: { id: string; camera?: { center: [number, number]; zoom: number } }[];
              };
              const L = (doc.lessons ?? []).find((x) => x.id === lesson);
              if (L?.camera?.center) {
                map.flyTo({ center: L.camera.center, zoom: L.camera.zoom ?? 6, essential: true });
              }
            }
          } catch {
            /* lesson camera optional */
          }
        }
        const applyGeom = () => {
          if (cancelled || !map.isStyleLoaded()) return false;
          syncCampaignGeometry(map, hit);
          return true;
        };
        if (!applyGeom()) {
          const retry = () => {
            if (applyGeom()) {
              map.off('load', retry);
              map.off('styledata', retry);
            }
          };
          map.on('load', retry);
          map.on('styledata', retry);
        }
      } catch (error) {
        console.warn('campaigns load failed', error);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [map, firstFrameSettled, setYear]);

  // Lazy-load econ observations once either M5 5.3 thematic layer is enabled.
  useEffect(() => {
    if (!hukouEnabled && !caoyunEnabled) return;
    if (econObservations.length > 0) return;
    let cancelled = false;
    void fetch(`${import.meta.env.BASE_URL}data/core/econ-observations.json`)
      .then((res) => (res.ok ? res.json() : null))
      .then((raw) => {
        if (!cancelled && raw) setEconObservations(parseObservationsPayload(raw));
      })
      .catch(() => {
        /* honest empty on fetch failure */
      });
    return () => {
      cancelled = true;
    };
  }, [hukouEnabled, caoyunEnabled, econObservations.length]);

  const isMobile = useIsMobile();
  const longPress = useMobileUi((s) => s.longPress);
  const longPressMenuRef = useRef<HTMLDivElement | null>(null);
  const [longPressPlacement, setLongPressPlacement] = useState<LongPressMenuPlacement | null>(null);

  useLayoutEffect(() => {
    const menu = longPressMenuRef.current;
    const host = menu?.parentElement;
    if (!longPress || !menu || !host) {
      setLongPressPlacement(null);
      return;
    }
    setLongPressPlacement(
      placeLongPressMenu({
        anchorX: longPress.x,
        anchorY: longPress.y,
        menuWidth: menu.offsetWidth,
        menuHeight: menu.offsetHeight,
        containerWidth: host.clientWidth,
        containerHeight: host.clientHeight,
      }),
    );
  }, [longPress]);
  const setLongPress = useMobileUi((s) => s.setLongPress);
  const addMultiSelect = useMobileUi((s) => s.addMultiSelect);

  // Sync admin selection into mobile bottom drawer (tap keeps drawer collapsed with summary card).
  useEffect(() => {
    const activeItem = selection?.items[selection.activeIndex] ?? null;
    if (!activeItem) {
      useMobileUi.getState().setSelectedSummary(null);
      return;
    }
    const idxEntry = unitIndexRef.current?.units[activeItem.unitId];
    const lifespan =
      idxEntry?.vf != null && idxEntry.vt != null ? `${idxEntry.vf}–${idxEntry.vt - 1}` : '';
    useMobileUi.getState().setSelectedSummary({
      unitId: activeItem.unitId,
      label: activeItem.label,
      level: activeItem.level,
      lifespan,
      overlapCount: selection?.items.length ?? 1,
    });
    if (isMobileViewport(window.innerWidth)) {
      useMobileUi.getState().setDrawerSnap(snapOnMapTap(useMobileUi.getState().drawerSnap));
    }
  }, [selection]);

  // Sync map tool status for the mobile ≡ menu.
  useEffect(() => {
    const tState = terrainController?.getState();
    useMobileUi.getState().syncMapStatus({
      terrainEnabled: tState?.enabled ?? false,
      terrainDisabled: tState?.disable3d ?? false,
      terrainDisableReason: tState?.disableReason ?? null,
      hukouEnabled,
      caoyunEnabled,
      profileActive,
    });
  }, [terrainController, terrainEnabled, terrainTick, hukouEnabled, caoyunEnabled, profileActive]);

  // Register imperative map actions for the mobile ≡ menu and bottom drawer.
  useEffect(() => {
    useMobileUi.getState().registerMapActions({
      toggleTerrain: () => {
        if (!terrainController) return;
        void terrainController.toggle().then(() => {
          replaceTerrainInLocation(terrainController.getState().enabled);
          setTerrainTick((value) => value + 1);
        });
      },
      toggleProfile: () => setProfileActive((value) => !value),
      toggleHukou: () => setHukouEnabled((value) => !value),
      toggleCaoyun: () => setCaoyunEnabled((value) => !value),
      clearSelection: () => {
        selectionRef.current = null;
        setSelection(null);
      },
      openDetail: (unitId: string) => openDetail(unitId),
      startProfileAt: (point: { lng: number; lat: number }) => {
        setProfileActive(true);
        setProfileVertices([point]);
      },
    });
  }, [terrainController, openDetail, setHukouEnabled, setCaoyunEnabled]);

  // DESIGN §14: long-press on mobile map opens multi-select / profile start actions without breaking pan or tap.
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !map) return;
    let timer: number | null = null;
    let startX = 0;
    let startY = 0;

    const cancelTimer = () => {
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      if (!isMobileViewport(window.innerWidth)) return;
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      cancelTimer();
      const rect = container.getBoundingClientRect();
      startX = event.clientX;
      startY = event.clientY;
      const relX = event.clientX - rect.left;
      const relY = event.clientY - rect.top;
      timer = window.setTimeout(() => {
        timer = null;
        const current = mapRef.current;
        if (!current) return;
        const lngLat = current.unproject([relX, relY]);
        const layers = adminHitLayerIds(lodRef.current.level).filter((id) => current.getLayer(id));
        let hitUnit: { unitId: string; label: string; level: string } | null = null;
        if (layers.length > 0) {
          const feats = current.queryRenderedFeatures([relX, relY], { layers });
          const first = feats[0];
          if (first) {
            const hit = hitFromFeatureProps(
              first.properties as Record<string, unknown>,
              first.sourceLayer ?? undefined,
              first.id,
            );
            if (hit) {
              const built = buildSelectionFromHits([hit], unitIndexRef.current);
              const item = built?.items[0];
              if (item) {
                hitUnit = { unitId: item.unitId, label: item.label, level: item.level };
              }
            }
          }
        }
        // 记录相对 .map-view（菜单的定位容器）的原始锚点；夹紧交给 placeLongPressMenu 按菜单实测尺寸计算。
        const hostRect = container.parentElement?.getBoundingClientRect() ?? rect;
        useMobileUi.getState().setLongPress({
          lng: lngLat.lng,
          lat: lngLat.lat,
          x: event.clientX - hostRect.left,
          y: event.clientY - hostRect.top,
          hitUnit,
        });
      }, LONG_PRESS_MS);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (timer === null) return;
      if (isLongPressMoved(startX, startY, event.clientX, event.clientY)) {
        cancelTimer();
      }
    };

    container.addEventListener('pointerdown', onPointerDown);
    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerup', cancelTimer);
    container.addEventListener('pointercancel', cancelTimer);
    return () => {
      cancelTimer();
      container.removeEventListener('pointerdown', onPointerDown);
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerup', cancelTimer);
      container.removeEventListener('pointercancel', cancelTimer);
    };
  }, [map]);

  return (
    <section
      data-walls={wallNarratives.length}
      className="map-view"
      data-testid="map-view"
      aria-label="地图"
      data-year={year}
    >
      <div ref={containerRef} className="map-canvas" data-testid="map-canvas" />
      {isMobile && longPress ? (
        <div
          ref={longPressMenuRef}
          className="mobile-longpress-menu"
          data-testid="mobile-longpress-menu"
          data-placement={longPressPlacement?.placement ?? 'above'}
          style={
            longPressPlacement
              ? { left: `${longPressPlacement.left}px`, top: `${longPressPlacement.top}px` }
              : { left: 0, top: 0, visibility: 'hidden' }
          }
          role="menu"
          aria-label="长按地图操作"
        >
          <button
            type="button"
            data-testid="mobile-longpress-profile-start"
            onClick={() => {
              setProfileActive(true);
              setProfileVertices([{ lng: longPress.lng, lat: longPress.lat }]);
              setLongPress(null);
            }}
          >
            设为剖面起点
          </button>
          {longPress.hitUnit ? (
            <button
              type="button"
              data-testid="mobile-longpress-multiselect"
              onClick={() => {
                addMultiSelect(longPress.hitUnit!);
                useMobileUi.getState().setDrawerSnap('collapsed');
                setLongPress(null);
              }}
            >
              加入多选（{longPress.hitUnit.label}）
            </button>
          ) : null}
          <button
            type="button"
            data-testid="mobile-longpress-cancel"
            onClick={() => setLongPress(null)}
          >
            取消
          </button>
        </div>
      ) : null}
      <CapitalLabels map={map} capitals={capitals} />
      <AdminUnitLabels map={map} labels={adminLabels} />
      <div className="map-overlay-top">
        <YearControl year={year} onChange={setYear} />
        <LockPlaceButton
          locked={lockPlace}
          onToggle={() => {
            const next = !useMapCommands.getState().lockPlace;
            useMapCommands.getState().setLockPlace(next);
            if (next) {
              const level = lodInfo.level === 'regime' ? 'regime' : lodInfo.level;
              useMapCommands.getState().setLockedAdminLevel(level);
            }
          }}
        />
        <MobileYearBadge year={year} territoryIndex={index} />
        <SubYearBadges index={index} year={year} />
        <TerritoryLegend index={index} year={year} activeGeomIds={activeStoryGeomIds} />
        <div
          className="econ-layer-toggles"
          data-testid="econ-layer-toggles"
          role="group"
          aria-label="经济专题图层"
        >
          <button
            type="button"
            data-testid="toggle-hukou-layer"
            aria-pressed={hukouEnabled}
            className={hukouEnabled ? 'is-active' : ''}
            onClick={() => setHukouEnabled((v) => !v)}
          >
            户口密度
          </button>
          <button
            type="button"
            data-testid="toggle-caoyun-layer"
            aria-pressed={caoyunEnabled}
            className={caoyunEnabled ? 'is-active' : ''}
            onClick={() => setCaoyunEnabled((v) => !v)}
          >
            汴河漕运
          </button>
        </div>
        {hukouEverEnabled ? (
          <ErrorBoundary
            title="户口密度图层加载失败"
            variant="overlay"
            resetKey={hukouAttempt}
            onDismiss={() => {
              setHukouEnabled(false);
              setHukouEverEnabled(false);
            }}
          >
            <Suspense fallback={null}>
              <LazyHukouLayerController
                map={map}
                enabled={hukouEnabled}
                year={year}
                mode={hukouMode}
                econObservations={econObservations}
                unitIndex={unitIndex}
                onModeChange={setHukouMode}
                onClose={() => setHukouEnabled(false)}
              />
            </Suspense>
          </ErrorBoundary>
        ) : null}
        {caoyunEverEnabled ? (
          <ErrorBoundary
            title="汴河漕运图层加载失败"
            variant="overlay"
            resetKey={caoyunAttempt}
            onDismiss={() => {
              setCaoyunEnabled(false);
              setCaoyunDetailOpen(false);
              setCaoyunEverEnabled(false);
            }}
          >
            <Suspense fallback={null}>
              <LazyCaoyunLayerController
                map={map}
                enabled={caoyunEnabled}
                year={year}
                econObservations={econObservations}
                storyGeomsRef={storyGeomsRef}
                detailOpen={caoyunDetailOpen}
                onDetailOpenChange={setCaoyunDetailOpen}
                onClose={() => {
                  setCaoyunEnabled(false);
                  setCaoyunDetailOpen(false);
                }}
              />
            </Suspense>
          </ErrorBoundary>
        ) : null}
        {!isMobile ? (
          <AdminSelectionCard
            selection={selection}
            hoverBroadcastId={chartHoverId}
            legendHint={lodInfo.legendHint}
            onPickIndex={(i) => {
              if (!selectionRef.current) return;
              const next = { ...selectionRef.current, activeIndex: i };
              selectionRef.current = next;
              setSelection(next);
            }}
            onClear={() => {
              selectionRef.current = null;
              setSelection(null);
            }}
            onOpenDetail={openDetail}
          />
        ) : null}
      </div>
      <ChartDockShell
        year={year}
        onYearChange={setYear}
        selectionLabel={selection?.items[selection.activeIndex]?.label ?? null}
      />
      <div className="map-corner">
        <ProfileControl
          active={profileActive}
          vertexCount={profileVertices.length}
          series={profileSeries}
          hoverT={profileHoverT}
          busy={profileBusy}
          error={profileError}
          selectedPass={selectedPass}
          onToggle={() => setProfileActive((value) => !value)}
          onClear={() => {
            setProfileActive(false);
            clearProfile();
          }}
          onHoverT={setProfileHoverT}
        />
        <TerrainControl controller={terrainController} />
        <ScsInset style={baseStyle} visible={insetVisible} />
        {selectedWall ? (
          <ErrorBoundary
            title="金界壕面板加载失败"
            variant="overlay"
            resetKey={selectedWall.id}
            onDismiss={() => setSelectedWall(null)}
          >
            <Suspense fallback={null}>
              <WallJinPanel wall={selectedWall} onClose={() => setSelectedWall(null)} />
            </Suspense>
          </ErrorBoundary>
        ) : null}
        {selectedCampaign ? (
          <ErrorBoundary
            title="战役面板加载失败"
            variant="overlay"
            resetKey={selectedCampaign.id}
            onDismiss={() => {
              setSelectedCampaign(null);
              if (map)
                void import('./campaigns')
                  .then(({ syncCampaignGeometry }) => syncCampaignGeometry(map, null))
                  .catch(() => {
                    /* optional campaign geometry cleanup */
                  });
            }}
          >
            <Suspense fallback={null}>
              <CampaignPanel
                campaign={selectedCampaign}
                regimeNames={
                  index
                    ? new Map(index.regimes.map((regime) => [regime.id, regime.name]))
                    : undefined
                }
                onClose={() => {
                  setSelectedCampaign(null);
                  if (map)
                    void import('./campaigns')
                      .then(({ syncCampaignGeometry }) => syncCampaignGeometry(map, null))
                      .catch(() => {
                        /* optional campaign geometry cleanup */
                      });
                }}
              />
            </Suspense>
          </ErrorBoundary>
        ) : null}
        <MapAttribution
          lines={mapAttribution([
            ...visibleDatasetIds(style, zoom),
            ...(terrainEnabled || profileSeries
              ? (['copernicus-glo30', 'mapterhorn'] as const)
              : []),
            ...(wallsOnMap ? (['osm'] as const) : []),
          ])}
        />
      </div>
    </section>
  );
}
