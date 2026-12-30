import { useEffect, useMemo, useState } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { Observation, UnitConv } from '../../../schema/types';
import { loadStoryGeoms, type StoryGeomFeature } from '../story-layers';
import {
  BIAN_HE_WORK_ID,
  buildCaoyunLegendSteps,
  CAOYUN_HIT_LAYER,
  CAOYUN_LINE_LAYER,
  CAOYUN_LINE_SOURCE,
  CAOYUN_SCHEMATIC_SPEED_PER_SEC,
  CaoyunPanel,
  extractBianCaoyunSeries,
  resolveCaoyunAtYear,
  syncCaoyunLayers,
  updateCaoyunParticlePositions,
} from './index';

type Props = {
  map: MapLibreMap | null;
  enabled: boolean;
  year: number;
  econObservations: readonly Observation[];
  storyGeomsRef: React.MutableRefObject<StoryGeomFeature[] | null>;
  detailOpen: boolean;
  onDetailOpenChange: (open: boolean) => void;
  onClose: () => void;
};

export function CaoyunLayerController({
  map,
  enabled,
  year,
  econObservations,
  storyGeomsRef,
  detailOpen,
  onDetailOpenChange,
  onClose,
}: Props) {
  const [songUnitConv, setSongUnitConv] = useState<UnitConv[]>([]);
  const [bianHeFeature, setBianHeFeature] = useState<GeoJSON.Feature<GeoJSON.LineString> | null>(
    null,
  );

  const series = useMemo(
    () => extractBianCaoyunSeries(econObservations, songUnitConv),
    [econObservations, songUnitConv],
  );
  const resolution = useMemo(() => resolveCaoyunAtYear(series, year), [series, year]);
  const legendSteps = useMemo(
    () => buildCaoyunLegendSteps(series, songUnitConv),
    [series, songUnitConv],
  );

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    if (songUnitConv.length === 0) {
      void fetch(`${import.meta.env.BASE_URL}data/core/unitconv-song.json`)
        .then((res) => (res.ok ? res.json() : null))
        .then((raw: { unitConv?: UnitConv[] } | null) => {
          if (!cancelled && Array.isArray(raw?.unitConv)) setSongUnitConv(raw.unitConv);
        })
        .catch(() => {});
    }
    if (!bianHeFeature) {
      const pick = (features: StoryGeomFeature[]) => {
        const hit = features.find(
          (f) => f.properties?.id === BIAN_HE_WORK_ID && f.geometry.type === 'LineString',
        );
        if (hit && !cancelled) {
          setBianHeFeature(hit as GeoJSON.Feature<GeoJSON.LineString>);
        }
      };
      if (storyGeomsRef.current) {
        pick(storyGeomsRef.current);
      } else {
        const baseHref = new URL(import.meta.env.BASE_URL, window.location.origin).href;
        void loadStoryGeoms(baseHref)
          .then((features) => {
            storyGeomsRef.current = features;
            pick(features);
          })
          .catch(() => {});
      }
    }
    return () => {
      cancelled = true;
    };
  }, [enabled, songUnitConv.length, bianHeFeature, storyGeomsRef]);

  useEffect(() => {
    if (!map) return;
    if (!enabled && !map.getSource(CAOYUN_LINE_SOURCE)) return;
    let rafId = 0;
    let lastTs = 0;
    let phase = 0;
    const flowCoords =
      bianHeFeature && bianHeFeature.geometry.type === 'LineString'
        ? ([...bianHeFeature.geometry.coordinates].reverse() as [number, number][])
        : [];

    const onLineClick = () => {
      onDetailOpenChange(true);
    };
    const onEnter = () => {
      map.getCanvas().style.cursor = 'pointer';
    };
    const onLeave = () => {
      map.getCanvas().style.cursor = '';
    };

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const startParticles = () => {
      if (!enabled || resolution.particleCount <= 0 || flowCoords.length < 2) return;
      if (reducedMotion) return;
      const tick = (ts: number) => {
        if (lastTs > 0) {
          const dtSec = Math.min(0.1, (ts - lastTs) / 1000);
          phase = (phase + dtSec * CAOYUN_SCHEMATIC_SPEED_PER_SEC) % 1;
          updateCaoyunParticlePositions(map, flowCoords, resolution.particleCount, phase);
        }
        lastTs = ts;
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
    };

    const apply = () => {
      if (!map.isStyleLoaded()) return false;
      syncCaoyunLayers(map, enabled, bianHeFeature, resolution, phase);
      if (enabled) {
        map.on('click', CAOYUN_HIT_LAYER, onLineClick);
        map.on('click', CAOYUN_LINE_LAYER, onLineClick);
        map.on('mouseenter', CAOYUN_HIT_LAYER, onEnter);
        map.on('mouseleave', CAOYUN_HIT_LAYER, onLeave);
        startParticles();
      }
      return true;
    };

    let retry: (() => void) | null = null;
    if (!apply()) {
      retry = () => {
        if (apply() && retry) {
          map.off('load', retry);
          map.off('styledata', retry);
        }
      };
      map.on('load', retry);
      map.on('styledata', retry);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (retry) {
        map.off('load', retry);
        map.off('styledata', retry);
      }
      map.off('click', CAOYUN_HIT_LAYER, onLineClick);
      map.off('click', CAOYUN_LINE_LAYER, onLineClick);
      map.off('mouseenter', CAOYUN_HIT_LAYER, onEnter);
      map.off('mouseleave', CAOYUN_HIT_LAYER, onLeave);
    };
  }, [map, enabled, bianHeFeature, resolution, onDetailOpenChange]);

  if (!enabled) return null;

  return (
    <CaoyunPanel
      resolution={resolution}
      series={series}
      legendSteps={legendSteps}
      detailOpen={detailOpen}
      onToggleDetail={() => onDetailOpenChange(!detailOpen)}
      onClose={onClose}
    />
  );
}
export default CaoyunLayerController;
