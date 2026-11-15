import { describe, expect, it } from 'vitest';
import { MVP_RANGE } from '../../src/config';

describe('config', () => {
  it('uses the MVP half-open year range 907-1369', () => {
    expect(MVP_RANGE).toEqual([907, 1369]);
  });
});
