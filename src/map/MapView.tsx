import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import { mapAttribution } from '@/lib/attribution';
import { YearControl } from '@/timeline/YearControl';
import { indexedYears, snapToIndexedYear } from '@/timeline/years';
import { MapAttribution } from './MapAttribution';
import { ScsInset } from './ScsInset';
import { SubYearBadges } from './SubYearBadges';
import { TerritoryLegend } from './TerritoryLegend';
import { CapitalLabels } from './CapitalLabels';
import { visibleCapitals } from './capital-display';
import { hiddenPieceIds, loadHandPieceClip } from './hand-piece-clip';
import {
  HATCH_BORROW_IMAGE,
  HATCH_MISSING_IMAGE,
  HATCH_TRIBAL_IMAGE,
  hatchImage,
  loadTerritoryIndex,
  setTerritoryYear,
  withTerritory,
  type TerritoryIndex,
} from './territory';
import { basemapStyle, visibleDatasetIds } from './style';
import { parseViewParams, parseYearParam, replaceYearInLocation, YEAR_RANGE } from './url';
import { shouldShowScsInset, viewportBounds } from './viewport';
import { exposeMapForTests, presentFinalFrame, sharePmtilesArchives } from './maplibre-setup';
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
  const [map, setMap] = useState<maplibregl.Map | null>(null);
  const [view, setView] = useState<MapViewState>(() => ({
    ...parseViewParams(window.location.search),
    width: 0,
    height: 0,
  }));
  const initialViewRef = useRef(view);
  const [index, setIndex] = useState<TerritoryIndex | null>(null);
  const [year, setYearState] = useState(() => parseYearParam(window.location.search));
  const yearRef = useRef(year);

  const baseHref = useMemo(
    () => new URL(import.meta.env.BASE_URL, window.location.origin).href,
    [],
  );
  const years = useMemo(() => (index === null ? [] : indexedYears(index)), [index]);
  const yearsRef = useRef(years);

  useEffect(() => {
    yearsRef.current = years;
  }, [years]);

  const applyYear = useCallback((next: number, writeUrl: boolean, list = yearsRef.current) => {
    const snapped =
      list.length > 0
        ? snapToIndexedYear(next, list)
        : Math.min(YEAR_RANGE[1], Math.max(YEAR_RANGE[0], next));
    yearRef.current = snapped;
    setYearState(snapped);
    if (writeUrl) replaceYearInLocation(snapped);
    const current = mapRef.current;
    if (current) setTerritoryYear(current, snapped, hiddenRef.current);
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
    const built = withTerritory(baseStyle, baseHref, parseYearParam(window.location.search));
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

      created.on('move', () => {
        const current = mapRef.current;
        if (!current) return;
        const mapCenter = current.getCenter();
        setView((previous) => ({
          ...previous,
          center: [mapCenter.lng, mapCenter.lat],
          zoom: current.getZoom(),
        }));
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
      setIndex(loaded);
      const clip = await loadHandPieceClip(baseHref, loaded?.pieces.length ?? 0);
      if (cancelled) return;
      hiddenRef.current = hiddenPieceIds(clip);
      const current = mapRef.current;
      if (!current) return;
      const apply = () => {
        if (cancelled) return;
        setTerritoryYear(current, yearRef.current, hiddenRef.current);
      };
      if (current.isStyleLoaded()) apply();
      else current.once('load', apply);
    })();
    return () => {
      cancelled = true;
    };
  }, [baseHref]);

  useEffect(() => {
    if (years.length === 0) return;
    const snapped = snapToIndexedYear(yearRef.current, years);
    if (snapped !== yearRef.current) applyYear(snapped, true, years);
  }, [years, applyYear]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!params.has('t')) replaceYearInLocation(yearRef.current);
  }, []);

  useEffect(() => {
    const onPop = () => {
      applyYear(parseYearParam(window.location.search), false);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [applyYear]);

  const capitals = useMemo(
    () => (index === null ? [] : visibleCapitals(index, year)),
    [index, year],
  );

  const { center, zoom, width, height } = view;
  const insetVisible = shouldShowScsInset(viewportBounds(center, zoom, width, height));

  return (
    <section className="map-view" data-testid="map-view" aria-label="地图" data-year={year}>
      <div ref={containerRef} className="map-canvas" data-testid="map-canvas" />
      <CapitalLabels map={map} capitals={capitals} />
      <div className="map-overlay-top">
        <YearControl year={year} years={years} onChange={setYear} />
        <SubYearBadges index={index} year={year} />
        <TerritoryLegend index={index} year={year} />
      </div>
      <div className="map-corner">
        <ScsInset style={baseStyle} visible={insetVisible} />
        <MapAttribution lines={mapAttribution(visibleDatasetIds(style, zoom))} />
      </div>
    </section>
  );
}
