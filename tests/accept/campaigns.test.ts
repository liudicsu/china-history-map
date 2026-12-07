import { describe, expect, it } from 'vitest';
import { loadCampaigns } from '../../scripts/lib/campaigns';

describe('campaigns accept @m4', () => {
  it('links only existing lessons; no invented strength', () => {
    const { campaigns, issues } = loadCampaigns();
    expect(issues.filter((i) => i.level === 'error')).toHaveLength(0);
    const allowed = new Set(['chanyuan-1004', 'jingkang-1127', 'caishi-1161', 'yashan-song-1279']);
    for (const c of campaigns) {
      for (const tag of c.tags ?? []) {
        if (typeof tag === 'string' && tag.startsWith('lesson:')) {
          expect(allowed.has(tag.slice('lesson:'.length))).toBe(true);
        }
      }
      for (const side of c.sides) {
        expect(side.strength).toBeUndefined();
      }
    }
  });
});
