import { useState } from 'react';
import { CompareMapPane, type CompareCamera } from './CompareMapPane';
import { useCompareSession } from './store';

/** Two maps (left A / right B); camera sync when cameraSync is on (DESIGN §7.2). */
export function SideBySide() {
  const yearA = useCompareSession((s) => s.yearA);
  const yearB = useCompareSession((s) => s.yearB);
  const cameraSync = useCompareSession((s) => s.cameraSync);
  const [camera, setCamera] = useState<CompareCamera | null>(null);

  return (
    <div className="compare-side" data-testid="compare-side">
      <div className="compare-side-map-wrap">
        <CompareMapPane
          year={yearA}
          className="compare-side-map"
          testId="compare-side-map-a"
          label={`A ${yearA}`}
          camera={cameraSync ? camera : null}
          onCamera={cameraSync ? setCamera : undefined}
        />
      </div>
      <div className="compare-side-map-wrap">
        <CompareMapPane
          year={yearB}
          className="compare-side-map"
          testId="compare-side-map-b"
          label={`B ${yearB}`}
          camera={cameraSync ? camera : null}
          onCamera={cameraSync ? setCamera : undefined}
        />
      </div>
    </div>
  );
}
