import { describe, expect, it } from 'vitest';
import {
  EMPTY_ESC_STACK,
  extractTerritoryKeyframeYears,
  isEditableTarget,
  resolveNextEscClose,
  resolveShortcut,
  SHORTCUT_HELP_GROUPS,
  stepKeyframeYear,
  stepStoryChapter,
  stepYearClamped,
  type EscStackSnapshot,
} from '@/shortcuts/model';
import { YEAR_RANGE } from '@/map/url';

describe('M6 6.3 快捷键分发（resolveShortcut）', () => {
  it('1–5 正确映射到五个现有模式', () => {
    expect(resolveShortcut({ key: '1' })).toEqual({ type: 'switch-mode', mode: 'explore' });
    expect(resolveShortcut({ key: '2' })).toEqual({ type: 'switch-mode', mode: 'story' });
    expect(resolveShortcut({ key: '3' })).toEqual({ type: 'switch-mode', mode: 'compare' });
    expect(resolveShortcut({ key: '4' })).toEqual({ type: 'switch-mode', mode: 'route' });
    expect(resolveShortcut({ key: '5' })).toEqual({ type: 'switch-mode', mode: 'lesson' });
    expect(resolveShortcut({ key: '6' })).toBeNull();
  });

  it('时间轴与关键帧快捷键映射正确（Space / ←→ / Shift+←→ / Alt+←→ / T）', () => {
    expect(resolveShortcut({ key: ' ', code: 'Space' })).toEqual({ type: 'toggle-play' });
    expect(resolveShortcut({ key: 'ArrowLeft' })).toEqual({ type: 'step-keyframe', direction: -1 });
    expect(resolveShortcut({ key: 'ArrowRight' })).toEqual({ type: 'step-keyframe', direction: 1 });
    expect(resolveShortcut({ key: 'ArrowLeft', shiftKey: true })).toEqual({
      type: 'step-year',
      delta: -10,
    });
    expect(resolveShortcut({ key: 'ArrowRight', shiftKey: true })).toEqual({
      type: 'step-year',
      delta: 10,
    });
    expect(resolveShortcut({ key: 'ArrowLeft', altKey: true })).toEqual({
      type: 'step-year',
      delta: -1,
    });
    expect(resolveShortcut({ key: 'ArrowRight', altKey: true })).toEqual({
      type: 'step-year',
      delta: 1,
    });
    expect(resolveShortcut({ key: 't' })).toEqual({ type: 'focus-year' });
    expect(resolveShortcut({ key: 'T', shiftKey: true })).toEqual({ type: 'focus-year' });
  });

  it('搜索、工具、帮助与关闭快捷键映射正确（/ / Ctrl+K / Cmd+K / L / G / P / ? / Esc）', () => {
    expect(resolveShortcut({ key: '/' })).toEqual({ type: 'open-search' });
    expect(resolveShortcut({ key: 'k', ctrlKey: true })).toEqual({ type: 'open-search' });
    expect(resolveShortcut({ key: 'K', metaKey: true })).toEqual({ type: 'open-search' });
    expect(resolveShortcut({ key: 'l' })).toEqual({ type: 'toggle-lock-place' });
    expect(resolveShortcut({ key: 'L' })).toEqual({ type: 'toggle-lock-place' });
    expect(resolveShortcut({ key: 'g' })).toEqual({ type: 'toggle-terrain' });
    expect(resolveShortcut({ key: 'G' })).toEqual({ type: 'toggle-terrain' });
    expect(resolveShortcut({ key: 'p' })).toEqual({ type: 'toggle-profile' });
    expect(resolveShortcut({ key: 'P' })).toEqual({ type: 'toggle-profile' });
    expect(resolveShortcut({ key: '?' })).toEqual({ type: 'toggle-help' });
    expect(resolveShortcut({ key: '/', shiftKey: true })).toEqual({ type: 'toggle-help' });
    expect(resolveShortcut({ key: 'Escape' })).toEqual({ type: 'escape' });
  });

  it('负向：输入态（input / textarea / select / contentEditable）屏蔽所有单键与方向键，但放行 Ctrl/Cmd+K 与 Esc', () => {
    const editableTargets = [
      { tagName: 'INPUT' },
      { tagName: 'textarea' },
      { tagName: 'SELECT' },
      { tagName: 'DIV', isContentEditable: true },
      {
        tagName: 'DIV',
        getAttribute: (name: string) => (name === 'contenteditable' ? 'true' : null),
      },
    ];

    const blockedEvents = [
      { key: '1' },
      { key: '5' },
      { key: ' ', code: 'Space' },
      { key: 'ArrowLeft' },
      { key: 'ArrowRight', shiftKey: true },
      { key: 'ArrowLeft', altKey: true },
      { key: '/' },
      { key: 't' },
      { key: 'l' },
      { key: 'g' },
      { key: 'p' },
      { key: '?' },
    ];

    for (const target of editableTargets) {
      expect(isEditableTarget(target)).toBe(true);
      for (const ev of blockedEvents) {
        expect(resolveShortcut({ ...ev, target })).toBeNull();
      }
      expect(resolveShortcut({ key: 'k', ctrlKey: true, target })).toEqual({ type: 'open-search' });
      expect(resolveShortcut({ key: 'k', metaKey: true, target })).toEqual({ type: 'open-search' });
      expect(resolveShortcut({ key: 'Escape', target })).toEqual({ type: 'escape' });
    }
  });

  it('负向：保护滑块（卷帘拖柄）方向键、按钮 Space、输入法组合态与浏览器组合键', () => {
    const slider = {
      tagName: 'DIV',
      getAttribute: (name: string) => (name === 'role' ? 'slider' : null),
    };
    expect(resolveShortcut({ key: 'ArrowLeft', target: slider })).toBeNull();
    expect(resolveShortcut({ key: 'ArrowRight', target: slider })).toBeNull();

    const button = { tagName: 'BUTTON' };
    expect(resolveShortcut({ key: ' ', code: 'Space', target: button })).toBeNull();

    expect(resolveShortcut({ key: '1', isComposing: true })).toBeNull();
    expect(resolveShortcut({ key: 'c', ctrlKey: true })).toBeNull();
    expect(resolveShortcut({ key: 'r', metaKey: true })).toBeNull();
  });
});

describe('M6 6.3 Esc 逐级关闭栈（resolveNextEscClose）', () => {
  it('空栈返回 null', () => {
    expect(resolveNextEscClose({ ...EMPTY_ESC_STACK })).toBeNull();
  });

  it('多层同时打开时严格按层级逐个关闭，不会一次清空', () => {
    const state: EscStackSnapshot = {
      ...EMPTY_ESC_STACK,
      helpOpen: true,
      searchOpen: true,
      onboardingVisible: true,
      priceCardOpen: true,
      mobileMenuOpen: true,
      longPressOpen: true,
      adminSelectionOpen: true,
      entityPanelOpen: true,
      chartDockOpen: true,
      hukouPanelOpen: true,
      lessonPanelOpen: true,
      profileActive: true,
      compareModeOpen: true,
    };

    const closedOrder: string[] = [];
    const flagByTarget: Record<string, keyof EscStackSnapshot> = {
      'help-overlay': 'helpOpen',
      'search-palette': 'searchOpen',
      'onboarding-bubble': 'onboardingVisible',
      'price-card': 'priceCardOpen',
      'mobile-menu': 'mobileMenuOpen',
      'long-press-menu': 'longPressOpen',
      'admin-selection-card': 'adminSelectionOpen',
      'entity-panel': 'entityPanelOpen',
      'chart-dock': 'chartDockOpen',
      'hukou-panel': 'hukouPanelOpen',
      'lesson-panel': 'lessonPanelOpen',
      'profile-tool': 'profileActive',
      'compare-mode': 'compareModeOpen',
    };

    for (let i = 0; i < 20; i += 1) {
      const next = resolveNextEscClose(state);
      if (!next) break;
      closedOrder.push(next);
      state[flagByTarget[next]!] = false;
    }

    expect(closedOrder).toEqual([
      'help-overlay',
      'search-palette',
      'onboarding-bubble',
      'price-card',
      'mobile-menu',
      'long-press-menu',
      'admin-selection-card',
      'entity-panel',
      'chart-dock',
      'hukou-panel',
      'lesson-panel',
      'profile-tool',
      'compare-mode',
    ]);
    expect(resolveNextEscClose(state)).toBeNull();
  });
});

describe('M6 6.3 关键帧、专题章节与年份步进', () => {
  it('stepYearClamped 正确步进并夹紧至 YEAR_RANGE', () => {
    expect(stepYearClamped(1111, 1)).toBe(1112);
    expect(stepYearClamped(1111, -1)).toBe(1110);
    expect(stepYearClamped(1111, 10)).toBe(1121);
    expect(stepYearClamped(1111, -10)).toBe(1101);
    expect(stepYearClamped(YEAR_RANGE[0], -10)).toBe(YEAR_RANGE[0]);
    expect(stepYearClamped(YEAR_RANGE[1], 10)).toBe(YEAR_RANGE[1]);
  });

  it('extractTerritoryKeyframeYears 提取去重升序变动年并过滤越界值', () => {
    const years = extractTerritoryKeyframeYears([
      { vf: 960, vt: 979 },
      { vf: 907, vt: 960 },
      { vf: 850, vt: 1400 },
      { vf: 1111, vt: 1127 },
    ]);
    expect(years).toEqual([907, 960, 979, 1111, 1127]);
  });

  it('stepKeyframeYear 在变动年列表中前进/后退，并处理边界与空列表', () => {
    const kf = [907, 960, 1080, 1111, 1127];
    expect(stepKeyframeYear(1080, 1, kf)).toBe(1111);
    expect(stepKeyframeYear(1080, -1, kf)).toBe(960);
    expect(stepKeyframeYear(1090, 1, kf)).toBe(1111);
    expect(stepKeyframeYear(1090, -1, kf)).toBe(1080);
    expect(stepKeyframeYear(1127, 1, kf)).toBe(1127);
    expect(stepKeyframeYear(907, -1, kf)).toBe(907);
    // 空列表退回 ±1 年
    expect(stepKeyframeYear(1111, 1, [])).toBe(1112);
    expect(stepKeyframeYear(1111, -1, [])).toBe(1110);
  });

  it('stepStoryChapter 正确夹紧章节范围 [1, total]', () => {
    expect(stepStoryChapter(1, -1, 5)).toBe(1);
    expect(stepStoryChapter(1, 1, 5)).toBe(2);
    expect(stepStoryChapter(5, 1, 5)).toBe(5);
    expect(stepStoryChapter(5, -1, 5)).toBe(4);
  });

  it('帮助浮层元数据包含四个分组与所有核心快捷键', () => {
    expect(SHORTCUT_HELP_GROUPS.map((g) => g.id)).toEqual(['modes', 'timeline', 'tools', 'help']);
    const allKeys = SHORTCUT_HELP_GROUPS.flatMap((g) => g.items.flatMap((i) => i.keys));
    for (const k of ['1', '5', 'Space', 'T', 'L', 'G', 'P', '?', 'Esc']) {
      expect(allKeys).toContain(k);
    }
  });
});
