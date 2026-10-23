import { useEffect, useRef } from 'react';
import { Map as MapLibreMap, type MapOptions } from 'maplibre-gl';
import { SCS_INSET_BOUNDS } from './viewport';
import { exposeMapForTests, presentFinalFrame, sharePmtilesArchives } from './maplibre-setup';
import 'maplibre-gl/dist/maplibre-gl.css';
import './map.css';

type ScsInsetStyle = Extract<MapOptions['style'], object>;

export function ScsInset({ style, visible }: { style: ScsInsetStyle; visible: boolean }) {
  const figureRef = useRef<HTMLElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);

  useEffect(() => {
    const figure = figureRef.current;
    const container = containerRef.current;
    if (!figure || !container) return;
    let stopPresent: (() => void) | undefined;
    try {
      sharePmtilesArchives(style);
      const map = new MapLibreMap({
        container,
        style,
        bounds: SCS_INSET_BOUNDS,
        interactive: false,
        attributionControl: false,
      });
      stopPresent = presentFinalFrame(map);
      exposeMapForTests('inset', map);
      map.on('error', (event) => {
        figure.dataset.mapError = String(event.error?.message ?? 'error');
      });
      mapRef.current = map;
    } catch {
      figure.dataset.state = 'no-webgl';
    }
    return () => {
      stopPresent?.();
      exposeMapForTests('inset', null);
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [visible, style]);

  if (!visible) return null;
  return (
    <figure ref={figureRef} data-testid="scs-inset" className="scs-inset" aria-label="南海诸岛附图">
      <figcaption>南海诸岛</figcaption>
      <div ref={containerRef} className="scs-inset-map" />
    </figure>
  );
}
