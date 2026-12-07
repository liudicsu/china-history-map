import { describe, expect, it } from 'vitest';
import {
  MVP_CAMPAIGN_IDS,
  hasAnyStepGeom,
  loadCampaigns,
  strengthLabel,
} from '../../scripts/lib/campaigns';

describe('campaigns @m4', () => {
  it('loads exactly the nine MVP campaigns with schema-valid entities', () => {
    const { campaigns, issues } = loadCampaigns();
    expect(issues.filter((i) => i.level === 'error')).toHaveLength(0);
    expect(campaigns).toHaveLength(9);
    expect(campaigns.map((c) => c.id).sort()).toEqual([...MVP_CAMPAIGN_IDS].sort());
    for (const c of campaigns) {
      expect(c.type).toBe('event');
      expect(['battle', 'campaign', 'siege']).toContain(c.kind);
      expect(c.sides.length).toBeGreaterThanOrEqual(2);
      expect(c.steps.length).toBeGreaterThanOrEqual(1);
      expect(c.sides.every((s) => !s.strength)).toBe(true);
      expect(hasAnyStepGeom(c)).toBe(false);
      expect(strengthLabel(c.sides[0]!)).toBe('暂无可靠数据');
    }
  });
});
