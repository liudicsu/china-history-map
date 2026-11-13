import { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import { mapAttribution } from '@/lib/attribution';
import { MapAttribution } from './MapAttribution';
import { ScsInset } from './ScsInset';
import { SubYearBadges } from './SubYearBadges';
import { TerritoryLegend } from './TerritoryLegend';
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
import { parseViewParams, parseYearParam } from './url';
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
  const [view, setView] = useState<MapViewState>(() => ({
    ...parseViewParams(window.location.search),
    width: 0,
    height: 0,
  }));
  const initialViewRef = useRef(view);
  const [index, setIndex] = useState<TerritoryIndex | null>(null);

  const baseHref = useMemo(
    () => new URL(import.meta.env.BASE_URL, window.location.origin).href,
    [],
  );
  const year = useMemo(() => parseYearParam(window.location.search), []);

  const baseStyle = useMemo(() => basemapStyle(baseHref), [baseHref]);
  const style = useMemo(() => {
    const built = withTerritory(baseStyle, baseHref, year);
    sharePmtilesArchives(built);
    return built;
  }, [baseStyle, baseHref, year]);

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

    let map: maplibregl.Map | null = null;
    let stopPresent: (() => void) | undefined;
    const { center, zoom } = initialViewRef.current;
    try {
      map = new maplibregl.Map({
        container,
        style,
        center,
        zoom,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
      });
      stopPresent = presentFinalFrame(map);
      exposeMapForTests('main', map);
      mapRef.current = map;

      const activeMap = map;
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

      map.on('move', () => {
        const current = mapRef.current;
        if (!current) return;
        const mapCenter = current.getCenter();
        setView((previous) => ({
          ...previous,
          center: [mapCenter.lng, mapCenter.lat],
          zoom: current.getZoom(),
        }));
      });

      map.on('error', (event) => {
        container.dataset.mapError = String(event.error?.message ?? 'error');
      });
    } catch {
      container.dataset.mapState = 'no-webgl';
    }

    return () => {
      stopPresent?.();
      exposeMapForTests('main', null);
      map?.remove();
      mapRef.current = null;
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
      const hidden = hiddenPieceIds(clip);
      if (hidden.length === 0) return;
      const current = mapRef.current;
      if (!current) return;
      const apply = () => {
        if (cancelled) return;
        setTerritoryYear(current, year, hidden);
      };
      if (current.isStyleLoaded()) apply();
      else current.once('load', apply);
    })();
    return () => {
      cancelled = true;
    };
  }, [baseHref, year]);

  const { center, zoom, width, height } = view;
  const insetVisible = shouldShowScsInset(viewportBounds(center, zoom, width, height));

  return (
    <section className="map-view" data-testid="map-view" aria-label="地图" data-year={year}>
      <div ref={containerRef} className="map-canvas" data-testid="map-canvas" />
      <div className="map-overlay-top">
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
