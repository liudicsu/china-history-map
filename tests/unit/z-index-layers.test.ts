import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = resolve(import.meta.dirname, '../..');

function extractZIndex(relPath: string, selector: string): number {
  const css = readFileSync(resolve(REPO_ROOT, relPath), 'utf8');
  const escaped = selector.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
  const blockRe = new RegExp(`(?:^|[}\\n])\\s*${escaped}\\s*\\{([^}]*)\\}`, 'gm');
  const matches: number[] = [];
  let m: RegExpExecArray | null;
  while ((m = blockRe.exec(css)) !== null) {
    const zMatch = /z-index\s*:\s*(-?\d+)\s*;/.exec(m[1]);
    if (zMatch) {
      matches.push(Number(zMatch[1]));
    }
  }
  if (matches.length === 0) {
    throw new Error(`No z-index declaration found for selector "${selector}" in ${relPath}`);
  }
  return matches[matches.length - 1];
}

describe('TR-212: Global overlay z-index hierarchy guard', () => {
  it('enforces strictly monotonic stacking across onboarding, header/menus, drawers, modal search, price card, preview banner, and shortcut help', () => {
    const onboardingBubble = extractZIndex('src/onboarding/onboarding.css', '.onboarding-bubble');
    const appHeaderMobile = extractZIndex('src/mobile/mobile.css', '.app-header');
    const lessonMenuList = extractZIndex('src/learn/learn.css', '.lesson-menu-list');
    const mobileTableViews = extractZIndex('src/a11y/table-views.css', '.table-views-panel');
    const mobileMenuDrawer = extractZIndex('src/mobile/mobile.css', '.mobile-menu-drawer');
    const searchPaletteBackdrop = extractZIndex(
      'src/search/search.css',
      '.search-palette-backdrop',
    );
    const priceCardPanel = extractZIndex('src/price/price-card.css', '.price-card-panel');
    const previewBanner = extractZIndex('src/styles/global.css', '#preview-banner');
    const shortcutHelpBackdrop = extractZIndex(
      'src/shortcuts/shortcuts.css',
      '.shortcut-help-backdrop',
    );

    // Onboarding bubble must stay below mobile header & lesson dropdown
    expect(onboardingBubble).toBeLessThan(appHeaderMobile);
    expect(onboardingBubble).toBeLessThan(lessonMenuList);

    // Header & lesson menu sit at the same chrome tier; mobile drawers/tables sit above header
    expect(appHeaderMobile).toBe(lessonMenuList);
    expect(appHeaderMobile).toBeLessThan(mobileTableViews);
    expect(appHeaderMobile).toBeLessThan(mobileMenuDrawer);

    // SearchPalette modal backdrop must explicitly sit above header, lesson menu, and mobile drawers (>= 50)
    expect(searchPaletteBackdrop).toBeGreaterThanOrEqual(50);
    expect(searchPaletteBackdrop).toBeGreaterThan(appHeaderMobile);
    expect(searchPaletteBackdrop).toBeGreaterThan(lessonMenuList);
    expect(searchPaletteBackdrop).toBeGreaterThan(mobileTableViews);
    expect(searchPaletteBackdrop).toBeGreaterThan(mobileMenuDrawer);

    // High-priority overlays strictly monotonic above SearchPalette
    expect(searchPaletteBackdrop).toBeLessThan(priceCardPanel);
    expect(priceCardPanel).toBeLessThan(previewBanner);
    expect(previewBanner).toBeLessThan(shortcutHelpBackdrop);
  });

  it('throws when querying a nonexistent selector (negative guard)', () => {
    expect(() => extractZIndex('src/search/search.css', '.nonexistent-overlay-layer')).toThrow(
      /No z-index declaration found/,
    );
  });
});
