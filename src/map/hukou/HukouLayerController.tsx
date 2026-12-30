import { useEffect, useMemo } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { Observation } from '../../../schema/types';
import type { UnitIndex } from '../unit-index';
import {
  buildHukouSnapshotData,
  extractHukouSnapshotYears,
  HUKOU_KOU_SOURCE,
  HukouPanel,
  selectHukouSnapshot,
  syncHukouLayers,
  type HukouLayerMode,
} from './index';

type Props = {
  map: MapLibreMap | null;
  enabled: boolean;
  year: number;
  mode: HukouLayerMode;
  econObservations: readonly Observation[];
  unitIndex: UnitIndex | null;
  onModeChange: (mode: HukouLayerMode) => void;
  onClose: () => void;
};

export function HukouLayerController({
  map,
  enabled,
  year,
  mode,
  econObservations,
  unitIndex,
  onModeChange,
  onClose,
}: Props) {
  const availableYears = useMemo(
    () => extractHukouSnapshotYears(econObservations),
    [econObservations],
  );
  const selection = useMemo(
    () => selectHukouSnapshot(year, availableYears),
    [year, availableYears],
  );
  const snapshot = useMemo(
    () =>
      selection.snapshotYear != null
        ? buildHukouSnapshotData(econObservations, selection.snapshotYear, unitIndex)
        : null,
    [econObservations, selection.snapshotYear, unitIndex],
  );

  useEffect(() => {
    if (!map) return;
    if (!enabled && !map.getSource(HUKOU_KOU_SOURCE)) return;
    const apply = () => {
      syncHukouLayers(map, enabled, snapshot, mode);
    };
    if (map.isStyleLoaded()) {
      apply();
    } else {
      map.once('styledata', apply);
    }
    return () => {
      map.off('styledata', apply);
    };
  }, [map, enabled, snapshot, mode]);

  if (!enabled) return null;

  return (
    <HukouPanel
      selection={selection}
      snapshot={snapshot}
      mode={mode}
      onModeChange={onModeChange}
      onClose={onClose}
    />
  );
}
export default HukouLayerController;
