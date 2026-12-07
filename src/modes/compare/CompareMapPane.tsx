/**
 * Lightweight MapLibre pane for compare swipe/side (A or B year).
 * Reuses basemap + territory + admin; invents no geometry.
 */
import { useEffect, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
import type { Map as MapLibreMap, MapStyleImageMissingEvent } from 'maplibre-gl';
import { applyAdminLod, withAdminUnits, setAdminYear } from '@/map/admin-units';
import { basemapStyle } from '@/map/style';
import {
  HATCH_BORROW_IMAGE,
  HATCH_MISSING_IMAGE,
  HATCH_TRIBAL_IMAGE,
  hatchImage,
  setTerritoryYear,
  withTerritory,
} from '@/map/territory';
import { sharePmtilesArchives } from '@/map/maplibre-setup';
import { parseViewParams } from '@/map/url';

export type CompareCamera = { center: [number, number]; zoom: number };

type Props = {
  year: number;
  className?: string;
  testId?: string;
  interactive?: boolean;
  /** When set, jump camera (from synced peer). */
  camera?: CompareCamera | null;
  onCamera?: (cam: CompareCamera) => void;
  /** Label badge inside pane */
  label?: string;
};

export function CompareMapPane({
  year,
  className,
  testId,
  interactive = true,
  camera,
  onCamera,
  label,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const syncingRef = useRef(false);
  const onCameraRef = useRef(onCamera);
  useEffect(() => {
    onCameraRef.current = onCamera;
  }, [onCamera]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const baseHref = new URL(import.meta.env.BASE_URL, window.location.origin).href;
    const initial = parseViewParams(window.location.search);
    const style = withAdminUnits(
      withTerritory(basemapStyle(baseHref), baseHref, year),
      baseHref,
      year,
    );
    sharePmtilesArchives(style);
    const map = new maplibregl.Map({
      container: el,
      style,
      center: initial.center,
      zoom: initial.zoom,
      interactive,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
    });
    mapRef.current = map;
    map.on('styleimagemissing', (event: MapStyleImageMissingEvent) => {
      const kind =
        event.id === HATCH_MISSING_IMAGE
          ? 'missing'
          : event.id === HATCH_TRIBAL_IMAGE
            ? 'tribal'
            : event.id === HATCH_BORROW_IMAGE
              ? 'borrow'
              : undefined;
      if (kind === undefined) return;
      if (map.hasImage(event.id)) return;
      map.addImage(event.id, hatchImage(kind));
    });
    const onLoad = () => {
      setTerritoryYear(map, year);
      setAdminYear(map, year);
      applyAdminLod(map, map.getZoom(), 'auto');
    };
    if (map.isStyleLoaded()) onLoad();
    else map.once('load', onLoad);
    map.on('zoomend', () => applyAdminLod(map, map.getZoom(), 'auto'));
    const emit = () => {
      if (syncingRef.current) return;
      const c = map.getCenter();
      onCameraRef.current?.({ center: [c.lng, c.lat], zoom: map.getZoom() });
    };
    map.on('moveend', emit);
    return () => {
      map.remove();
      mapRef.current = null;
    };
    // mount once per pane instance
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const apply = () => {
      setTerritoryYear(map, year);
      setAdminYear(map, year);
      applyAdminLod(map, map.getZoom(), 'auto');
    };
    if (map.isStyleLoaded()) apply();
    else map.once('load', apply);
  }, [year]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !camera) return;
    const cur = map.getCenter();
    const same =
      Math.abs(cur.lng - camera.center[0]) < 1e-7 &&
      Math.abs(cur.lat - camera.center[1]) < 1e-7 &&
      Math.abs(map.getZoom() - camera.zoom) < 1e-6;
    if (same) return;
    syncingRef.current = true;
    map.jumpTo({ center: camera.center, zoom: camera.zoom });
    requestAnimationFrame(() => {
      syncingRef.current = false;
    });
  }, [camera]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.boxZoom.disable();
    if (!interactive) {
      map.dragPan.disable();
      map.scrollZoom.disable();
      map.doubleClickZoom.disable();
      map.touchZoomRotate.disable();
    } else {
      map.dragPan.enable();
      map.scrollZoom.enable();
      map.doubleClickZoom.enable();
    }
  }, [interactive]);

  return (
    <div className={className} data-testid={testId} data-compare-year={year}>
      <div ref={containerRef} className="compare-map-pane-canvas" />
      {label ? <span className="compare-map-pane-label">{label}</span> : null}
    </div>
  );
}
