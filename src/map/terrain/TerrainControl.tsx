import { useEffect, useState } from 'react';
import type { TerrainController } from './controller';
import { DEFAULT_EXAGGERATION } from './controller';
import { replaceTerrainInLocation } from '../url-deferred';

export function TerrainControl({ controller }: { controller: TerrainController | null }) {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!controller) return;
    const id = window.setInterval(() => setTick((value) => value + 1), 400);
    return () => window.clearInterval(id);
  }, [controller]);

  if (!controller) return null;
  void tick;
  const state = controller.getState();
  const disabled3d = state.disable3d;

  return (
    <div className="terrain-control" data-testid="terrain-control">
      <button
        type="button"
        className="terrain-3d-btn"
        data-testid="terrain-3d-btn"
        aria-pressed={state.enabled}
        aria-keyshortcuts="G"
        disabled={disabled3d && !state.enabled}
        title={disabled3d ? (state.disableReason ?? '3D 不可用') : '3D 地形（G）'}
        onClick={() => {
          void controller.toggle().then(() => {
            replaceTerrainInLocation(controller.getState().enabled);
            setTick((value) => value + 1);
          });
        }}
      >
        3D
      </button>
      {disabled3d ? (
        <p className="terrain-hint" data-testid="terrain-downgrade-hint">
          {state.disableReason ?? '仅 2D 晕渲'}
        </p>
      ) : null}
      {state.enabled && !disabled3d ? (
        <label className="terrain-exaggeration">
          夸张
          <input
            type="range"
            min={1}
            max={3}
            step={0.1}
            data-testid="terrain-exaggeration"
            value={state.exaggeration}
            onChange={(event) => {
              controller.setExaggeration(Number(event.target.value));
              setTick((value) => value + 1);
            }}
          />
          <span>{state.exaggeration.toFixed(1)}</span>
        </label>
      ) : null}
      {state.enabled ? (
        <span className="terrain-provider" data-testid="terrain-provider">
          {state.provider === 'local'
            ? '同源 DEM'
            : state.provider === 'aws'
              ? 'AWS'
              : 'Mapterhorn'}
        </span>
      ) : null}
      {!state.enabled ? (
        <span className="terrain-default-exaggeration" hidden>
          {DEFAULT_EXAGGERATION}
        </span>
      ) : null}
    </div>
  );
}
