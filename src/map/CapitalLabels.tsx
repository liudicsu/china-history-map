import { useEffect, useState } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { VisibleCapital } from './capital-display';

export function CapitalLabels({
  map,
  capitals,
}: {
  map: MapLibreMap | null;
  capitals: readonly VisibleCapital[];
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
    <div className="capital-labels" data-testid="capital-labels" aria-hidden>
      {capitals.map((capital) => {
        const point = map.project([capital.lng, capital.lat]);
        return (
          <span
            key={capital.id}
            className="capital-label"
            data-capital-id={capital.id}
            style={{ transform: `translate(${point.x}px, ${point.y}px) translate(-50%, 8px)` }}
          >
            {capital.name}
          </span>
        );
      })}
    </div>
  );
}
