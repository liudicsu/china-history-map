/**
 * M6 6.2 Empty-state "试试看" deep links for every mode (DESIGN §2 / §3.9).
 * Every link references real, verified data in public/data/ (unit-index.json,
 * stories.json, route-graph.json) within the MVP 907–1279 range.
 */
import type { CompareSubMode } from '@/modes/compare/types';
import type { Traveler } from '@/routes/pathfind';

export type EmptyStateMode = 'explore' | 'story' | 'compare' | 'route';

export const ALL_EMPTY_STATE_MODES: readonly EmptyStateMode[] = [
  'explore',
  'story',
  'compare',
  'route',
] as const;

export interface TryExample {
  readonly id: string;
  readonly mode: EmptyStateMode;
  readonly scenario: string;
  readonly label: string;
  readonly description: string;
  readonly href: string;
  readonly entityId?: string;
  readonly storyId?: string;
  readonly route?: {
    readonly from: string;
    readonly to: string;
    readonly year: number;
    readonly yearB: number;
    readonly traveler: Traveler;
  };
  readonly compare?: {
    readonly yearA: number;
    readonly yearB: number;
    readonly cmp: CompareSubMode;
  };
}

export const MODE_TRY_EXAMPLES: Readonly<Record<EmptyStateMode, readonly TryExample[]>> = {
  explore: [
    {
      id: 'explore-s1-hangzhou',
      mode: 'explore',
      scenario: 'S1',
      label: '杭州钱塘县沿革（1111）',
      description: '查看钱塘县名称谱系泳道与隶属变迁',
      href: '?m=place&t=1111&entity=unit:hvd_40079&c=120.16862,30.29412&z=8.2',
      entityId: 'unit:hvd_40079',
    },
    {
      id: 'explore-s5-shaoxing',
      mode: 'explore',
      scenario: 'S5',
      label: '绍兴山阴县隶属阶梯（1111）',
      description: '追溯山阴县上级隶属与同名异地',
      href: '?m=place&t=1111&entity=unit:hvd_40762&c=120.57826,30.00451&z=8.2',
      entityId: 'unit:hvd_40762',
    },
    {
      id: 'explore-s10-kaifeng',
      mode: 'explore',
      scenario: 'S10',
      label: '北宋开封县与熙宁物价（1070）',
      description: '打开开封县详情与熙宁年间物价参考',
      href: '?m=place&t=1070&entity=unit:hvd_44323&c=114.34333,34.78548&z=8.2',
      entityId: 'unit:hvd_44323',
    },
  ],
  story: [
    {
      id: 'story-s3-huanghe',
      mode: 'story',
      scenario: 'S3',
      label: '黄河北流、东流与 1128 夺淮',
      description: '看黄河 1128 年夺淮前后的河道演变',
      href: '?m=story&story=huanghe-beiliu&ch=1',
      storyId: 'huanghe-beiliu',
    },
    {
      id: 'story-s2-bian',
      mode: 'story',
      scenario: 'S2',
      label: '汴河：北宋的命脉',
      description: '沿汴河漕运看北宋都城给养与运河变迁',
      href: '?m=story&story=bian-river&ch=1',
      storyId: 'bian-river',
    },
    {
      id: 'story-s11-huaiqin',
      mode: 'story',
      scenario: 'S11',
      label: '宋金对峙：淮河—秦岭一线',
      description: '追踪靖康之后宋金边界形成与对峙格局',
      href: '?m=story&story=song-jin-huaiqin&ch=1',
      storyId: 'song-jin-huaiqin',
    },
  ],
  compare: [
    {
      id: 'compare-s4-kaifeng',
      mode: 'compare',
      scenario: 'S4',
      label: '955 vs 1111 开封周边政区差异',
      description: '对照五代后周与北宋徽宗朝开封政区变动',
      href: '?m=compare&t=955&tB=1111&cmp=diff&pos=0.5&c=114.34333,34.78548&z=7.5',
      compare: { yearA: 955, yearB: 1111, cmp: 'diff' },
    },
    {
      id: 'compare-s3-huanghe',
      mode: 'compare',
      scenario: 'S3',
      label: '1127 vs 1129 黄河夺淮前后卷帘',
      description: '卷帘对比 1128 年前后疆域与河淮格局',
      href: '?m=compare&t=1127&tB=1129&cmp=swipe&pos=0.5&c=116.5,34.2&z=6',
      compare: { yearA: 1127, yearB: 1129, cmp: 'swipe' },
    },
    {
      id: 'compare-s11-songjin',
      mode: 'compare',
      scenario: 'S11',
      label: '1111 辽宋夏 vs 1142 宋金划淮',
      description: '卷帘对比北宋并立格局与绍兴和议后划淮局面',
      href: '?m=compare&t=1111&tB=1142&cmp=swipe&pos=0.5&c=114.5,33.5&z=5',
      compare: { yearA: 1111, yearB: 1142, cmp: 'swipe' },
    },
  ],
  route: [
    {
      id: 'route-s7-kaifeng-hangzhou',
      mode: 'route',
      scenario: 'S7',
      label: '北宋汴河漕运：开封 → 杭州（1100）',
      description: '沿汴河—淮河—江南运河并跨 1135 对比',
      href: '?m=route&t=1100&rf=kaifeng&rt=hangzhou&rmode=grain-barge&ry=1100,1135',
      route: {
        from: 'kaifeng',
        to: 'hangzhou',
        year: 1100,
        yearB: 1135,
        traveler: 'grain-barge',
      },
    },
    {
      id: 'route-s11-linan-zhongdu',
      mode: 'route',
      scenario: 'S11',
      label: '范成大使金：临安 → 中都（1170）',
      description: '经盱眙—泗州过宋金淮河界北上燕京',
      href: '?m=route&t=1170&rf=linan&rt=zhongdu&rmode=official&ry=1170,1142',
      route: {
        from: 'linan',
        to: 'zhongdu',
        year: 1170,
        yearB: 1142,
        traveler: 'official',
      },
    },
    {
      id: 'route-s8-changan-chengdu',
      mode: 'route',
      scenario: 'S8',
      label: '蜀道关隘：京兆府 → 成都（1100）',
      description: '经剑门关入蜀路线与跨时代对照',
      href: '?m=route&t=1100&rf=changan&rt=chengdu&rmode=official&ry=1100,1142',
      route: {
        from: 'changan',
        to: 'chengdu',
        year: 1100,
        yearB: 1142,
        traveler: 'official',
      },
    },
  ],
};

export function getExamplesForMode(mode: EmptyStateMode): readonly TryExample[] {
  return MODE_TRY_EXAMPLES[mode];
}
