import { describe, expect, it } from 'vitest';
import type { YearLabel } from '../../schema/types';
import {
  DRAWER_SNAPS,
  LONG_PRESS_MOVE_TOLERANCE_PX,
  MOBILE_BREAKPOINT_PX,
  MOBILE_COMPARE_SUBMODES,
  MOBILE_MODE_OPTIONS,
  drawerHeightPercent,
  beginDrawerGesture,
  drawerGestureMoved,
  finishDrawerGesture,
  formatMobileYearBadge,
  placeLongPressMenu,
  isCompareSubModeAllowedOnMobile,
  isLongPressMoved,
  isMobileViewport,
  nextSnapOnHandleClick,
  nextSnapOnSwipe,
  normalizeCompareSubModeForViewport,
  shouldDefaultEnable3dTerrain,
  snapOnMapTap,
} from '@/mobile/layout-model';

describe('M6 6.1 mobile viewport breakpoint', () => {
  it('treats < 768px as mobile and >= 768px as desktop', () => {
    expect(MOBILE_BREAKPOINT_PX).toBe(768);
    expect(isMobileViewport(390)).toBe(true);
    expect(isMobileViewport(767)).toBe(true);
    expect(isMobileViewport(768)).toBe(false);
    expect(isMobileViewport(1280)).toBe(false);
  });

  it('rejects invalid / non-positive viewport widths (negative)', () => {
    expect(isMobileViewport(0)).toBe(false);
    expect(isMobileViewport(-390)).toBe(false);
    expect(isMobileViewport(Number.NaN)).toBe(false);
    expect(isMobileViewport(Number.POSITIVE_INFINITY)).toBe(false);
  });
});

describe('M6 6.1 three-snap bottom drawer state machine', () => {
  it('defines collapsed / half / full snaps with monotonically increasing heights', () => {
    expect(DRAWER_SNAPS).toEqual(['collapsed', 'half', 'full']);
    expect(drawerHeightPercent('collapsed')).toBeLessThan(drawerHeightPercent('half'));
    expect(drawerHeightPercent('half')).toBeLessThan(drawerHeightPercent('full'));
  });

  it('keeps drawer collapsed when tapping a map target', () => {
    expect(snapOnMapTap(null)).toBe('collapsed');
    expect(snapOnMapTap('collapsed')).toBe('collapsed');
    expect(snapOnMapTap('half')).toBe('collapsed');
    expect(snapOnMapTap('full')).toBe('collapsed');
  });

  it('cycles collapsed -> half -> full -> collapsed on handle click', () => {
    expect(nextSnapOnHandleClick('collapsed')).toBe('half');
    expect(nextSnapOnHandleClick('half')).toBe('full');
    expect(nextSnapOnHandleClick('full')).toBe('collapsed');
  });

  it('transitions on vertical swipe up/down past threshold and clamps at ends', () => {
    expect(nextSnapOnSwipe('collapsed', -45)).toBe('half');
    expect(nextSnapOnSwipe('half', -60)).toBe('full');
    expect(nextSnapOnSwipe('full', -80)).toBe('full');

    expect(nextSnapOnSwipe('full', 50)).toBe('half');
    expect(nextSnapOnSwipe('half', 40)).toBe('collapsed');
    expect(nextSnapOnSwipe('collapsed', 100)).toBe('collapsed');
  });

  it('ignores sub-threshold swipes and invalid numeric inputs (negative)', () => {
    expect(nextSnapOnSwipe('collapsed', -15)).toBe('collapsed');
    expect(nextSnapOnSwipe('half', 20)).toBe('half');
    expect(nextSnapOnSwipe('half', 0)).toBe('half');
    expect(nextSnapOnSwipe('half', Number.NaN)).toBe('half');
    expect(nextSnapOnSwipe('half', -80, 0)).toBe('half');
    expect(nextSnapOnSwipe('half', -80, -10)).toBe('half');
  });
});

describe('M6 6.1 mobile year badge formatting', () => {
  it('formats 955 multi-regime year label as "955·显德二年 [后周…+5]"', () => {
    const entry = (
      regimeId: string,
      regime: string,
      era: string,
      text: string,
      ruler?: string,
    ) => ({
      regimeId,
      regime,
      era,
      ordinal: 1,
      label: text,
      ruler,
      primary: false,
      confidence: 'high' as const,
      source: 'ddbc-time',
    });
    const label: YearLabel = {
      y: 955,
      yLabel: '955',
      ganzhi: '乙卯',
      approx: false,
      entries: [
        { ...entry('regime:later-zhou', '后周', '显德', '显德二年', '柴荣'), primary: true },
        entry('regime:southern-tang', '南唐', '保大', '保大十三年'),
        entry('regime:later-shu', '后蜀', '广政', '广政十八年'),
        entry('regime:southern-han', '南汉', '乾和', '乾和十三年'),
        entry('regime:northern-han', '北汉', '乾祐', '乾祐八年'),
        entry('regime:khitan-liao', '辽', '应历', '应历五年'),
      ],
    };
    const badge = formatMobileYearBadge(955, label);
    expect(badge.text).toBe('955·显德二年 [后周…+5]');
    expect(badge.primaryEra).toBe('显德二年');
    expect(badge.primaryRegime).toBe('后周');
    expect(badge.extraRegimeCount).toBe(5);
    expect(badge.ganzhi).toBe('乙卯');
    expect(badge.entries).toHaveLength(6);
  });

  it('deduplicates same regime mid-year era changes when counting extra regimes', () => {
    const label: YearLabel = {
      y: 960,
      yLabel: '960',
      ganzhi: '庚申',
      approx: false,
      entries: [
        {
          regimeId: 'regime:northern-song',
          regime: '北宋',
          era: '建隆',
          ordinal: 1,
          label: '建隆元年',
          primary: true,
          confidence: 'high',
          source: 'ddbc-time',
        },
        {
          regimeId: 'regime:northern-song',
          regime: '北宋',
          era: '建隆',
          ordinal: 1,
          label: '建隆元年（续）',
          primary: false,
          confidence: 'high',
          source: 'ddbc-time',
        },
      ],
    };
    const badge = formatMobileYearBadge(960, label);
    expect(badge.text).toBe('960·建隆元年 [北宋]');
    expect(badge.extraRegimeCount).toBe(0);
  });

  it('falls back honestly to real territory regimes without inventing era names when era data is missing', () => {
    const badge = formatMobileYearBadge(1080, null, ['北宋', '辽', '西夏']);
    expect(badge.text).toBe('1080 年 [北宋…+2]');
    expect(badge.primaryEra).toBeNull();
    expect(badge.extraRegimeCount).toBe(2);
  });

  it('returns plain year when both era data and fallback regimes are absent (negative)', () => {
    const badge = formatMobileYearBadge(
      907,
      { y: 907, yLabel: '907', ganzhi: '丁卯', approx: false, entries: [] },
      [],
    );
    expect(badge.text).toBe('907 年');
    expect(badge.primaryEra).toBeNull();
    expect(badge.primaryRegime).toBeNull();
    expect(badge.entries).toHaveLength(0);
  });
});

describe('M6 6.1 mobile modes, compare constraints, 3D default off, and long-press', () => {
  it('exposes all five mobile mode dropdown options', () => {
    expect(MOBILE_MODE_OPTIONS.map((m) => m.id)).toEqual([
      'explore',
      'story',
      'compare',
      'route',
      'lesson',
    ]);
  });

  it('restricts mobile compare mode to swipe and diff only (no side-by-side)', () => {
    expect(MOBILE_COMPARE_SUBMODES).toEqual(['swipe', 'diff']);
    expect(isCompareSubModeAllowedOnMobile('swipe')).toBe(true);
    expect(isCompareSubModeAllowedOnMobile('diff')).toBe(true);
    expect(isCompareSubModeAllowedOnMobile('side')).toBe(false);
    expect(isCompareSubModeAllowedOnMobile('ghost')).toBe(false);

    expect(normalizeCompareSubModeForViewport('side', true)).toBe('swipe');
    expect(normalizeCompareSubModeForViewport('ghost', true)).toBe('swipe');
    expect(normalizeCompareSubModeForViewport('diff', true)).toBe('diff');
    expect(normalizeCompareSubModeForViewport('side', false)).toBe('side');
  });

  it('disables 3D terrain by default on mobile while allowing manual enable', () => {
    expect(shouldDefaultEnable3dTerrain({ mobile: true, urlTerrainParam: false })).toBe(false);
    expect(shouldDefaultEnable3dTerrain({ mobile: true, urlTerrainParam: true })).toBe(false);
    expect(
      shouldDefaultEnable3dTerrain({
        mobile: true,
        urlTerrainParam: false,
        userManuallyEnabled: true,
      }),
    ).toBe(true);

    expect(shouldDefaultEnable3dTerrain({ mobile: false, urlTerrainParam: false })).toBe(false);
    expect(shouldDefaultEnable3dTerrain({ mobile: false, urlTerrainParam: true })).toBe(true);
  });

  it('detects pointer movement exceeding long-press tolerance', () => {
    expect(isLongPressMoved(100, 100, 105, 105)).toBe(false);
    expect(isLongPressMoved(100, 100, 100 + LONG_PRESS_MOVE_TOLERANCE_PX + 1, 100)).toBe(true);
    expect(isLongPressMoved(Number.NaN, 100, 100, 100)).toBe(true);
  });
});

describe('M6 6.1 single swipe changes at most one drawer snap', () => {
  it('stops a single 120px upward swipe from collapsed at half, not full', () => {
    const gesture = beginDrawerGesture(600, 'collapsed');
    expect(finishDrawerGesture(gesture, 600 - 120)).toBe('half');
    expect(finishDrawerGesture(gesture, 600 - 90)).toBe('half');
    expect(finishDrawerGesture(gesture, 600 - 150)).toBe('half');
    expect(finishDrawerGesture(gesture, 600 - 600)).toBe('half');
  });

  it('advances one snap per gesture from half and clamps downward swipes', () => {
    expect(finishDrawerGesture(beginDrawerGesture(400, 'half'), 400 - 150)).toBe('full');
    expect(finishDrawerGesture(beginDrawerGesture(200, 'full'), 200 + 150)).toBe('half');
    expect(finishDrawerGesture(beginDrawerGesture(300, 'half'), 300 + 150)).toBe('collapsed');
    expect(finishDrawerGesture(beginDrawerGesture(300, 'collapsed'), 300 + 150)).toBe('collapsed');
  });

  it('keeps the snap for sub-threshold or invalid gesture input (negative)', () => {
    expect(finishDrawerGesture(beginDrawerGesture(300, 'collapsed'), 285)).toBe('collapsed');
    expect(finishDrawerGesture(beginDrawerGesture(300, 'half'), Number.NaN)).toBe('half');
    expect(finishDrawerGesture(null, 100)).toBeNull();
    expect(beginDrawerGesture(Number.NaN, 'collapsed')).toBeNull();
    expect(drawerGestureMoved(beginDrawerGesture(300, 'collapsed'), 250)).toBe(true);
    expect(drawerGestureMoved(beginDrawerGesture(300, 'collapsed'), 290)).toBe(false);
  });
});

describe('M6 6.1 long-press menu stays inside the container', () => {
  const base = { menuWidth: 156, menuHeight: 40, containerWidth: 360, containerHeight: 500 };

  function expectInside(p: { left: number; top: number }, margin = 8) {
    expect(p.left).toBeGreaterThanOrEqual(margin);
    expect(p.top).toBeGreaterThanOrEqual(margin);
    expect(p.left + base.menuWidth).toBeLessThanOrEqual(base.containerWidth - margin);
    expect(p.top + base.menuHeight).toBeLessThanOrEqual(base.containerHeight - margin);
  }

  it('clamps the menu at the left edge (previously left ≈ -38)', () => {
    const p = placeLongPressMenu({ ...base, anchorX: 2, anchorY: 250 });
    expectInside(p);
    expect(p.left).toBe(8);
  });

  it('clamps the menu at the right edge', () => {
    const p = placeLongPressMenu({ ...base, anchorX: 358, anchorY: 250 });
    expectInside(p);
    expect(p.left + base.menuWidth).toBe(base.containerWidth - 8);
  });

  it('flips the menu below the anchor near the top edge', () => {
    const p = placeLongPressMenu({ ...base, anchorX: 180, anchorY: 4 });
    expectInside(p);
    expect(p.placement).toBe('below');
    expect(p.top).toBeGreaterThanOrEqual(4);
  });

  it('keeps the menu inside near the bottom edge and at corners', () => {
    expectInside(placeLongPressMenu({ ...base, anchorX: 180, anchorY: 498 }));
    expectInside(placeLongPressMenu({ ...base, anchorX: 0, anchorY: 0 }));
    expectInside(placeLongPressMenu({ ...base, anchorX: 360, anchorY: 500 }));
  });

  it('centers above the anchor when there is room', () => {
    const p = placeLongPressMenu({ ...base, anchorX: 180, anchorY: 250 });
    expect(p.placement).toBe('above');
    expect(p.left).toBe(180 - 78);
    expect(p.top).toBe(250 - 12 - 40);
  });

  it('falls back to the safe margin when the menu is wider than the container (negative)', () => {
    const p = placeLongPressMenu({
      anchorX: 10,
      anchorY: 100,
      menuWidth: 500,
      menuHeight: 40,
      containerWidth: 360,
      containerHeight: 500,
    });
    expect(p.left).toBe(8);
    const bad = placeLongPressMenu({
      anchorX: Number.NaN,
      anchorY: Number.NaN,
      menuWidth: 156,
      menuHeight: 40,
      containerWidth: 360,
      containerHeight: 500,
    });
    expectInside(bad);
  });
});
