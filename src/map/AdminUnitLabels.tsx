import { useEffect, useState } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { VisibleAdminLabel } from './admin-labels';

/**
 * HTML seat labels (DESIGN §4.4) — same approach as CapitalLabels.
 * No MapLibre glyphs / symbol layers.
 */
export function AdminUnitLabels({
  map,
  labels,
}: {
  map: MapLibreMap | null;
  labels: readonly VisibleAdminLabel[];
}) {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!map) return;
    const update = () => setTick((value) => value + 1);
    map.on('move', update);
    map.on('zoom', update);
    map.on('resize', update);
    update();
    return () => {
      map.off('move', update);
      map.off('zoom', update);
      map.off('resize', update);
    };
  }, [map]);

  if (!map) return null;
  void tick;

  return (
    <div className="admin-unit-labels" data-testid="admin-unit-labels" aria-hidden>
      {labels.map((item) => {
        const point = map.project([item.lng, item.lat]);
        return (
          <span
            key={item.unitId}
            className="admin-unit-label"
            data-testid="admin-unit-label"
            data-unit-id={item.unitId}
            data-level={item.level}
            style={{ transform: `translate(${point.x}px, ${point.y}px) translate(-50%, -120%)` }}
          >
            <span className="admin-unit-label-dot" aria-hidden />
            <span className="admin-unit-label-text">
              <span className="admin-unit-label-hist">{item.historicalName}</span>
              {item.modernName ? (
                <span className="admin-unit-label-modern">（今{item.modernName}）</span>
              ) : null}
            </span>
          </span>
        );
      })}
    </div>
  );
}
