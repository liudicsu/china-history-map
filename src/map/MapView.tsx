import { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import { mapAttribution } from '@/lib/attribution';
import { MapAttribution } from './MapAttribution';
import { ScsInset } from './ScsInset';
import { basemapStyle, visibleDatasetIds } from './style';
import { parseViewParams } from './url';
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

  const style = useMemo(() => {
    const built = basemapStyle(new URL(import.meta.env.BASE_URL, window.location.origin).href);
    sharePmtilesArchives(built);
    return built;
  }, []);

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

  const { center, zoom, width, height } = view;
  const insetVisible = shouldShowScsInset(viewportBounds(center, zoom, width, height));

  return (
    <section className="map-view" data-testid="map-view" aria-label="地图">
      <div ref={containerRef} className="map-canvas" data-testid="map-canvas" />
      <div className="map-corner">
        <ScsInset style={style} visible={insetVisible} />
        <MapAttribution lines={mapAttribution(visibleDatasetIds(style, zoom))} />
      </div>
    </section>
  );
}
