/** TR-176：加载 core/campaigns.json。 */

export type CampaignSide = {
  regime: string;
  commander?: string;
  strength?: { lo: number; hi: number; source: unknown };
};

export type CampaignStep = {
  t: { y: number; precision?: string } | [{ y: number }, { y: number }];
  side: number;
  action: string;
  from?: string;
  to?: string;
  geom?: GeoJSON.Geometry;
  confidence: string;
};

export type Campaign = {
  id: string;
  type: 'event';
  kind: string;
  name: string;
  nameTrad?: string;
  date: { y: number; precision?: string } | [{ y: number }, { y: number }];
  sides: CampaignSide[];
  steps: CampaignStep[];
  outcome?: string;
  present?: string;
  tags?: string[];
  confidence: string;
};

let promise: Promise<Campaign[]> | null = null;

export function loadCampaigns(): Promise<Campaign[]> {
  if (!promise) {
    promise = fetch(`${import.meta.env.BASE_URL}data/core/campaigns.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`campaigns.json HTTP ${r.status}`);
        return r.json();
      })
      .then((doc: { campaigns?: Campaign[] }) => doc.campaigns ?? [])
      .catch((err) => {
        promise = null;
        throw err;
      });
  }
  return promise;
}

export function resetCampaignsCacheForTest(): void {
  promise = null;
}

export function findCampaign(list: Campaign[], id: string): Campaign | undefined {
  return list.find((c) => c.id === id);
}

export function campaignYear(c: Campaign): number {
  const d = c.date;
  if (Array.isArray(d)) return d[0]?.y ?? 1000;
  return d.y;
}

export function lessonTag(c: Campaign): string | null {
  for (const tag of c.tags ?? []) {
    if (tag.startsWith('lesson:')) return tag.slice('lesson:'.length);
  }
  return null;
}

export function strengthDisplay(side: CampaignSide): string {
  if (!side.strength) return '暂无可靠数据';
  return `${side.strength.lo}–${side.strength.hi}`;
}

export function hasStepGeometry(c: Campaign): boolean {
  return c.steps.some((s) => s.geom != null);
}
