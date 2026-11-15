import { describe, expect, it } from 'vitest';
import { useMapCommands } from './map-commands';

describe('map command bridge (TR-97)', () => {
  it('each go() gets a new seq so repeating the same lesson view re-applies it', () => {
    const { go } = useMapCommands.getState();
    go({ year: 1111, camera: { center: [110, 37], zoom: 4.2 } });
    const first = useMapCommands.getState().command;
    go({ year: 1111, camera: { center: [110, 37], zoom: 4.2 } });
    const second = useMapCommands.getState().command;
    expect(first?.year).toBe(1111);
    expect(second?.seq).toBe((first?.seq ?? 0) + 1);
  });

  it('reportYear stores the slider year for scrub-to-year questions', () => {
    useMapCommands.getState().reportYear(1114);
    expect(useMapCommands.getState().year).toBe(1114);
  });
});
