/**
 * TR-234：第 7 轮查漏补缺全部 4 项 P2 行为回归。
 * 零 public/data/ 依赖：所有外部数据与模块加载均使用内存桩或临时目录。
 */
import './year-control-minidom';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { beginIntent, invalidateIntent } from '@/app/intent-sequence';
import { changeMobileMode, runOnboardingDemo, type ModeActionContext } from '@/app/mode-actions';
import { CampaignPanel } from '@/map/campaigns/panel';
import type { Campaign } from '@/map/campaigns/load';
import { isCoreJsonDataPath, renderServiceWorkerSource } from '@/offline/sw-template';
import { PriceCardPanel } from '@/price/PriceCardPanel';
import { usePriceCard } from '@/store/price-card';
import {
  RELEASE_EXCLUDED_DATA_FILES,
  pruneUnusedReleaseAssets,
} from '../../scripts/build/release-prune';
import type { Story } from '../../schema/story';
import {
  miniDocument,
  miniWindow,
  queryByTestId,
  type MiniElement,
  type MiniEvent,
  type MiniNode,
} from './year-control-minidom';

const storyLoaderMock = vi.hoisted(() => ({
  loadStories: vi.fn<() => Promise<Story[]>>(),
}));

vi.mock('@/modes/story/load', () => ({
  loadStories: () => storyLoaderMock.loadStories(),
}));

const roots: Root[] = [];
const tempDirs: string[] = [];

function textOf(node: MiniNode | null): string {
  if (!node) return '';
  let out = (node as unknown as { textContent?: string }).textContent ?? '';
  for (const child of node.childNodes) out += textOf(child);
  return out;
}

async function flush(): Promise<void> {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 15));
  });
}

function makeModeContext(overrides: Partial<ModeActionContext> = {}): ModeActionContext {
  return {
    year: 1111,
    isMobile: true,
    baseHref: 'http://localhost/china-history-map/',
    lessons: [],
    stories: [],
    active: null,
    compareActive: false,
    storySessionId: null,
    closeLesson: vi.fn(),
    closeCompare: vi.fn(),
    closeStorySession: vi.fn(),
    openCompare: vi.fn(),
    openStorySession: vi.fn(),
    openLesson: vi.fn(),
    replaceSearchAndBump: vi.fn(),
    bumpUrlEpoch: vi.fn(),
    handleOpenEntity: vi.fn(),
    setMobileDrawerSnap: vi.fn(),
    setStories: vi.fn(),
    setStoriesError: vi.fn(),
    ...overrides,
  };
}

afterEach(async () => {
  for (const root of roots.splice(0)) {
    await act(async () => {
      root.unmount();
    });
  }
  while (miniDocument.body.childNodes.length > 0) {
    miniDocument.body.removeChild(miniDocument.body.childNodes[0]!);
  }
  usePriceCard.setState({ open: false, activeTab: 'card', selectedPresetId: null });
  storyLoaderMock.loadStories.mockReset();
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
  vi.restoreAllMocks();
});

describe('TR-234 P2-1: PriceCardPanel 焦点管理、Tab 语义与 CSS 清理', () => {
  it('打开时将焦点移入面板，Escape 关闭后将焦点归还触发按钮，并具备 tablist/tab/aria-selected 语义', async () => {
    const trigger = miniDocument.createElement('button');
    trigger.setAttribute('data-testid', 'header-price-btn');
    miniDocument.body.appendChild(trigger);
    (trigger as unknown as { focus: () => void }).focus();
    expect(miniDocument.activeElement).toBe(trigger);

    const host = miniDocument.createElement('div');
    miniDocument.body.appendChild(host);
    const root = createRoot(host as unknown as Element);
    roots.push(root);

    usePriceCard.setState({ open: true, activeTab: 'card' });
    await act(async () => {
      root.render(createElement(PriceCardPanel, { year: 1111 }));
    });
    await flush();

    const panel = queryByTestId(host, 'price-card-panel');
    const closeBtn = queryByTestId(host, 'price-card-close');
    const tabCard = queryByTestId(host, 'price-tab-card');
    const tabConverter = queryByTestId(host, 'price-tab-converter');
    expect(panel).not.toBeNull();
    expect(panel?.getAttribute('role')).toBe('dialog');
    expect(closeBtn).not.toBeNull();
    expect(miniDocument.activeElement).toBe(closeBtn);

    const tabList = tabCard?.parentNode as MiniElement | null;
    expect(tabList?.getAttribute('role')).toBe('tablist');
    expect(tabCard?.getAttribute('role')).toBe('tab');
    expect(tabConverter?.getAttribute('role')).toBe('tab');
    expect(tabCard?.getAttribute('aria-selected')).toBe('true');
    expect(tabConverter?.getAttribute('aria-selected')).toBe('false');

    await act(async () => {
      usePriceCard.getState().setActiveTab('converter');
    });
    expect(tabCard?.getAttribute('aria-selected')).toBe('false');
    expect(tabConverter?.getAttribute('aria-selected')).toBe('true');

    await act(async () => {
      miniDocument.dispatchEvent({
        type: 'keydown',
        key: 'Escape',
        preventDefault: () => {},
      } as unknown as MiniEvent);
    });
    await flush();

    expect(usePriceCard.getState().open).toBe(false);
    expect(miniDocument.activeElement).toBe(trigger);
  });

  it('price-card.css 移除重复的 .app-header-price-btn 覆盖规则并在移动端补齐 44px 触控区', () => {
    const css = readFileSync(join(process.cwd(), 'src/price/price-card.css'), 'utf8');
    expect(css).not.toContain('.app-header-price-btn');
    const mobileIdx = css.indexOf('@media (max-width: 767px)');
    expect(mobileIdx).toBeGreaterThan(-1);
    const mobileSection = css.slice(mobileIdx);
    expect(mobileSection).toContain('min-height: 44px');
    expect(mobileSection).toContain('min-width: 44px');
  });
});

describe('TR-234 P2-2: CampaignPanel 中文政权名与自然历史表述', () => {
  it('将步骤中的 0-based 下标映射为中文政权名并替换「无可靠几何」', async () => {
    const campaign: Campaign = {
      id: 'event:caishi-1161',
      type: 'event',
      name: '采石之战',
      kind: 'battle',
      confidence: 'medium',
      date: { y: 1161 },
      present: '今安徽马鞍山采石矶',
      sides: [
        { regime: 'song_south', commander: '虞允文' },
        { regime: 'jin', commander: '完颜亮' },
      ],
      steps: [
        { t: { y: 1161 }, side: 1, action: '金主亮企图渡江', from: '采石', confidence: 'medium' },
        {
          t: { y: 1161 },
          side: 0,
          action: '宋军于采石矶拒敌',
          from: '采石',
          to: '江北',
          confidence: 'medium',
          geom: {
            type: 'LineString',
            coordinates: [
              [118.4, 31.6],
              [118.5, 31.7],
            ],
          },
        },
        { t: { y: 1161 }, side: 9, action: '后续追击', confidence: 'low' },
      ],
      outcome: '宋军获胜',
    };
    const regimeNames = new Map<string, string>([
      ['song_south', '南宋'],
      ['jin', '金'],
    ]);

    const host = miniDocument.createElement('div');
    miniDocument.body.appendChild(host);
    const root = createRoot(host as unknown as Element);
    roots.push(root);

    await act(async () => {
      root.render(
        createElement(CampaignPanel, {
          campaign,
          onClose: () => {},
          regimeNames,
        }),
      );
    });

    const step0 = textOf(queryByTestId(host, 'campaign-step-0'));
    const step1 = textOf(queryByTestId(host, 'campaign-step-1'));
    const step2 = textOf(queryByTestId(host, 'campaign-step-2'));

    expect(step0).toContain('[金]');
    expect(step0).not.toContain('[1]');
    expect(step0).toContain('暂缺确切行军路线');
    expect(step0).not.toContain('无可靠几何');

    expect(step1).toContain('[南宋]');
    expect(step1).not.toContain('[0]');
    expect(step1).not.toContain('暂缺确切行军路线');
    expect(step1).not.toContain('无可靠几何');

    expect(step2).toContain('[参战方]');
    expect(step2).not.toContain('[9]');
  });
});

describe('TR-234 P2-3: SW 缓存 data/osm/ GeoJSON 与发布剔除 osm-package.zip', () => {
  it('导出与渲染后的 SW isCoreJsonDataPath 均缓存 data/osm/*.geojson 且排除 zip/csv', () => {
    expect(isCoreJsonDataPath('data/osm/walls-jin-jiehao.geojson')).toBe(true);
    expect(isCoreJsonDataPath('data/osm/osm-package.zip')).toBe(false);
    expect(isCoreJsonDataPath('data/osm/wall_osm_map.csv')).toBe(false);

    const swSrc = renderServiceWorkerSource({
      version: 'test-v1',
      precacheUrls: ['index.html'],
    });
    const match = swSrc.match(/function isCoreJsonDataPath\(relPath\) \{[\s\S]*?\n\}/);
    expect(match).not.toBeNull();
    const fn = new Function(match![0] + '; return isCoreJsonDataPath;')() as (
      relPath: string,
    ) => boolean;
    expect(fn('data/osm/walls-jin-jiehao.geojson')).toBe(true);
    expect(fn('data/osm/osm-package.zip')).toBe(false);
    expect(fn('data/osm/wall_osm_map.csv')).toBe(false);
    expect(fn('data/core/territory-hand.json')).toBe(true);
  });

  it('pruneUnusedReleaseAssets 仅在 release 构建剔除 osm-package.zip 且保留在用 GeoJSON', () => {
    expect(RELEASE_EXCLUDED_DATA_FILES).toContain('data/osm/osm-package.zip');
    const dir = mkdtempSync(join(tmpdir(), 'chm-tr234-prune-'));
    tempDirs.push(dir);
    mkdirSync(join(dir, 'data', 'osm'), { recursive: true });
    const zipPath = join(dir, 'data', 'osm', 'osm-package.zip');
    const geoPath = join(dir, 'data', 'osm', 'walls-jin-jiehao.geojson');
    writeFileSync(zipPath, 'fake-zip');
    writeFileSync(geoPath, '{"type":"FeatureCollection","features":[]}');

    pruneUnusedReleaseAssets(dir, 'preview');
    expect(existsSync(zipPath)).toBe(true);
    expect(existsSync(geoPath)).toBe(true);

    const removed = pruneUnusedReleaseAssets(dir, 'release');
    expect(removed).toContain('data/osm/osm-package.zip');
    expect(existsSync(zipPath)).toBe(false);
    expect(existsSync(geoPath)).toBe(true);
  });
});

describe('TR-234 P2-4: mode-actions 异步专题回调与 App handleTreeSelect 意图序号守卫', () => {
  it('changeMobileMode("story") 在异步加载期间意图失效时丢弃过期成功/失败回调', async () => {
    const w = miniWindow as unknown as Record<string, unknown>;
    w.location = { search: '' };

    let resolveStories!: (stories: Story[]) => void;
    const p1 = new Promise<Story[]>((res) => {
      resolveStories = res;
    });
    storyLoaderMock.loadStories.mockReturnValueOnce(p1);

    const token = beginIntent();
    const ctx = makeModeContext({ intentToken: token });
    changeMobileMode(ctx, 'story');

    invalidateIntent();
    resolveStories([{ id: 's1', title: '测试专题', chapters: [] } as unknown as Story]);
    await flush();

    expect(ctx.setStories).not.toHaveBeenCalled();
    expect(ctx.openStorySession).not.toHaveBeenCalled();

    let rejectStories!: (err: Error) => void;
    const p2 = new Promise<Story[]>((_res, rej) => {
      rejectStories = rej;
    });
    storyLoaderMock.loadStories.mockReturnValueOnce(p2);
    const token2 = beginIntent();
    const ctx2 = makeModeContext({ intentToken: token2 });
    changeMobileMode(ctx2, 'story');
    invalidateIntent();
    rejectStories(new Error('offline'));
    await flush();

    expect(ctx2.setStoriesError).not.toHaveBeenCalledWith(expect.any(String));

    storyLoaderMock.loadStories.mockResolvedValueOnce([
      { id: 's2', title: '有效专题', chapters: [] } as unknown as Story,
    ]);
    const token3 = beginIntent();
    const ctx3 = makeModeContext({ intentToken: token3 });
    changeMobileMode(ctx3, 'story');
    await flush();

    expect(ctx3.setStories).toHaveBeenCalledTimes(1);
    expect(ctx3.openStorySession).toHaveBeenCalledWith('s2', 1);
  });

  it('runOnboardingDemo(story) 在异步加载期间意图失效时丢弃过期回调', async () => {
    let resolveStories!: (stories: Story[]) => void;
    const p3 = new Promise<Story[]>((res) => {
      resolveStories = res;
    });
    storyLoaderMock.loadStories.mockReturnValueOnce(p3);

    const token = beginIntent();
    const ctx = makeModeContext({ intentToken: token });
    runOnboardingDemo(ctx, { kind: 'story', storyId: 'demo-1' });

    invalidateIntent();
    resolveStories([{ id: 'demo-1', title: '演示专题', chapters: [] } as unknown as Story]);
    await flush();

    expect(ctx.setStories).not.toHaveBeenCalled();
    expect(ctx.openStorySession).not.toHaveBeenCalled();
  });

  it('App.tsx handleTreeSelect 在成功分支 .then() 具备 treeSelectSeqRef 序号守卫', () => {
    const appSrc = readFileSync(join(process.cwd(), 'src/app/App.tsx'), 'utf8');
    const fnStart = appSrc.indexOf('const handleTreeSelect =');
    expect(fnStart).toBeGreaterThan(-1);
    const fnSlice = appSrc.slice(fnStart, fnStart + 1400);
    const thenIdx = fnSlice.indexOf('.then(');
    const catchIdx = fnSlice.indexOf('.catch(');
    expect(thenIdx).toBeGreaterThan(-1);
    expect(catchIdx).toBeGreaterThan(thenIdx);
    const thenBody = fnSlice.slice(thenIdx, catchIdx);
    expect(thenBody).toContain('if (treeToken !== treeSelectSeqRef.current) return;');
  });
});
