import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  attachDialogFocus,
  type DialogContainerLike,
  type DialogDocumentLike,
  type FocusableElementLike,
} from '@/a11y/useDialogFocus';
import { SearchPalette } from '@/search/SearchPalette';
import { ShortcutHelpOverlay } from '@/shortcuts/ShortcutHelpOverlay';
import type { UnitIndex } from '@/map/unit-index';

function createMockElement(name: string, connected = true) {
  let activeOwner: MockDocument | null = null;
  const el = {
    name,
    isConnected: connected,
    focusCalls: 0,
    focus() {
      el.focusCalls += 1;
      if (activeOwner) activeOwner.activeElement = el;
    },
    contains(node: unknown) {
      return node === el;
    },
    _bind(doc: MockDocument) {
      activeOwner = doc;
      return el;
    },
  };
  return el;
}

class MockDocument implements DialogDocumentLike {
  activeElement: unknown = null;
  private listeners = new Map<string, Set<(event: unknown) => void>>();

  addEventListener(type: string, listener: (event: unknown) => void): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener);
  }

  removeEventListener(type: string, listener: (event: unknown) => void): void {
    this.listeners.get(type)?.delete(listener);
  }

  dispatch(type: string, event: Record<string, unknown>): void {
    for (const listener of Array.from(this.listeners.get(type) ?? [])) {
      listener(event);
    }
  }
}

function createMockContainer(doc: MockDocument, items: ReturnType<typeof createMockElement>[]) {
  const container: DialogContainerLike & { focusCalls: number } = {
    isConnected: true,
    focusCalls: 0,
    focus() {
      container.focusCalls += 1;
      doc.activeElement = container;
    },
    contains(node: unknown) {
      return node === container || items.includes(node as ReturnType<typeof createMockElement>);
    },
    querySelector<T extends FocusableElementLike = FocusableElementLike>() {
      return (items[0] ?? null) as unknown as T | null;
    },
    querySelectorAll<T extends FocusableElementLike = FocusableElementLike>() {
      return items as unknown as ArrayLike<T>;
    },
  };
  return container;
}

describe('TR-207 P1-1: attachDialogFocus shared focus controller', () => {
  it('focuses initial target on open, traps Tab/Shift+Tab, and restores focus on close', () => {
    const doc = new MockDocument();
    const trigger = createMockElement('trigger')._bind(doc);
    const input = createMockElement('input')._bind(doc);
    const closeBtn = createMockElement('close')._bind(doc);
    const outside = createMockElement('outside')._bind(doc);
    const container = createMockContainer(doc, [input, closeBtn]);
    doc.activeElement = trigger;

    const scheduled: Array<() => void> = [];
    const cleanup = attachDialogFocus({
      doc,
      getContainer: () => container,
      getInitialFocus: () => input,
      shouldRestoreFocus: () => true,
      isRestoreSuppressed: () => false,
      schedule: (fn) => {
        scheduled.push(fn);
        return scheduled.length as unknown as ReturnType<typeof setTimeout>;
      },
      cancelSchedule: () => undefined,
    });

    // Run open focus timer
    scheduled.shift()?.();
    expect(doc.activeElement).toBe(input);

    // Shift+Tab on first focusable wraps to last
    const shiftTabPrev = vi.fn();
    doc.dispatch('keydown', { key: 'Tab', shiftKey: true, preventDefault: shiftTabPrev });
    expect(shiftTabPrev).toHaveBeenCalledTimes(1);
    expect(doc.activeElement).toBe(closeBtn);

    // Tab on last focusable wraps to first
    const tabPrev = vi.fn();
    doc.dispatch('keydown', { key: 'Tab', shiftKey: false, preventDefault: tabPrev });
    expect(tabPrev).toHaveBeenCalledTimes(1);
    expect(doc.activeElement).toBe(input);

    // If focus somehow lands outside, Tab pulls it back into container
    doc.activeElement = outside;
    const pullPrev = vi.fn();
    doc.dispatch('keydown', { key: 'Tab', shiftKey: false, preventDefault: pullPrev });
    expect(pullPrev).toHaveBeenCalledTimes(1);
    expect(doc.activeElement).toBe(input);

    // Close restores focus to trigger
    cleanup();
    scheduled.shift()?.();
    expect(doc.activeElement).toBe(trigger);
  });

  it('does NOT steal focus back to trigger when restore is suppressed (e.g. selecting a search hit)', () => {
    const doc = new MockDocument();
    const trigger = createMockElement('search-btn')._bind(doc);
    const input = createMockElement('search-input')._bind(doc);
    const entityPanelFocus = createMockElement('entity-panel-close')._bind(doc);
    const container = createMockContainer(doc, [input]);
    doc.activeElement = trigger;

    let suppressed = false;
    const scheduled: Array<() => void> = [];
    const cleanup = attachDialogFocus({
      doc,
      getContainer: () => container,
      getInitialFocus: () => input,
      shouldRestoreFocus: () => true,
      isRestoreSuppressed: () => suppressed,
      schedule: (fn) => {
        scheduled.push(fn);
        return scheduled.length as unknown as ReturnType<typeof setTimeout>;
      },
      cancelSchedule: () => undefined,
    });

    scheduled.shift()?.();
    expect(doc.activeElement).toBe(input);

    // User selects a hit: suppress restore and move focus to target panel
    suppressed = true;
    entityPanelFocus.focus();
    cleanup();
    while (scheduled.length > 0) scheduled.shift()?.();

    expect(doc.activeElement).toBe(entityPanelFocus);
    expect(trigger.focusCalls).toBe(0);
  });

  it('handles Escape and click-outside while ignoring inside and trigger clicks', () => {
    const doc = new MockDocument();
    const trigger = createMockElement('badge-trigger')._bind(doc);
    const closeBtn = createMockElement('badge-close')._bind(doc);
    const outside = createMockElement('map-canvas')._bind(doc);
    const container = createMockContainer(doc, [closeBtn]);
    doc.activeElement = trigger;

    const onEscape = vi.fn();
    const onClickOutside = vi.fn();
    const cleanup = attachDialogFocus({
      doc,
      getContainer: () => container,
      getInitialFocus: () => closeBtn,
      shouldRestoreFocus: () => true,
      isRestoreSuppressed: () => false,
      getOnEscape: () => onEscape,
      getOnClickOutside: () => onClickOutside,
      getOutsideIgnored: () => [trigger as unknown as DialogContainerLike],
      schedule: () => 0 as unknown as ReturnType<typeof setTimeout>,
      cancelSchedule: () => undefined,
    });

    // Click inside container -> ignored
    doc.dispatch('mousedown', { target: closeBtn });
    expect(onClickOutside).toHaveBeenCalledTimes(0);

    // Click on trigger button -> ignored (let button toggle)
    doc.dispatch('pointerdown', { target: trigger });
    expect(onClickOutside).toHaveBeenCalledTimes(0);

    // Click outside -> closes once even if pointerdown + mousedown both fire
    doc.dispatch('pointerdown', { target: outside });
    doc.dispatch('mousedown', { target: outside });
    expect(onClickOutside).toHaveBeenCalledTimes(1);

    // Escape -> calls onEscape and stops propagation
    const preventDefault = vi.fn();
    const stopPropagation = vi.fn();
    doc.dispatch('keydown', { key: 'Escape', preventDefault, stopPropagation });
    expect(onEscape).toHaveBeenCalledTimes(1);
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(stopPropagation).toHaveBeenCalledTimes(1);

    cleanup();
  });
});

describe('TR-207 P1-1: Dialog components markup & ARIA contract', () => {
  const sampleIndex: UnitIndex = {
    schema: 'unit-index/1',
    units: {
      'u-hz': { name: '杭州', level: 'r2', vf: 907, vt: 1129, parents: [], placeId: 'p-hz' },
    },
    places: {
      'p-hz': { name: '杭州' },
    },
  };

  it('SearchPalette renders aria-modal="true", role="dialog", and error retry button', () => {
    const htmlWithIndex = renderToStaticMarkup(
      createElement(SearchPalette, {
        open: true,
        index: sampleIndex,
        onClose: () => undefined,
        onSelect: () => undefined,
      }),
    );
    expect(htmlWithIndex).toContain('role="dialog"');
    expect(htmlWithIndex).toContain('aria-modal="true"');
    expect(htmlWithIndex).toContain('data-testid="search-palette"');

    const htmlWithError = renderToStaticMarkup(
      createElement(SearchPalette, {
        open: true,
        index: null,
        error: '政区索引加载失败，请检查网络后重试。',
        onRetry: () => undefined,
        onClose: () => undefined,
        onSelect: () => undefined,
      }),
    );
    expect(htmlWithError).toContain('data-testid="search-error"');
    expect(htmlWithError).toContain('data-testid="search-retry"');
    expect(htmlWithError).toContain('重试');
  });

  it('ShortcutHelpOverlay and TableViewsPanel render expected dialog/panel containers', () => {
    const helpHtml = renderToStaticMarkup(
      createElement(ShortcutHelpOverlay, { open: true, onClose: () => undefined }),
    );
    expect(helpHtml).toContain('role="dialog"');
    expect(helpHtml).toContain('aria-modal="true"');

    const tableSrc = readFileSync(join(process.cwd(), 'src/a11y/TableViewsPanel.tsx'), 'utf8');
    expect(tableSrc).toContain('useDialogFocus(');
    expect(tableSrc).toContain('initialFocusRef: closeBtnRef');
    expect(tableSrc).toContain('tabIndex={-1}');

    const badgeSrc = readFileSync(join(process.cwd(), 'src/mobile/MobileYearBadge.tsx'), 'utf8');
    expect(badgeSrc).toContain('useDialogFocus(');
    expect(badgeSrc).toContain('onEscape: handleClose');
    expect(badgeSrc).toContain('onClickOutside: handleClose');
    expect(badgeSrc).toContain('outsideIgnoreRefs');
  });
});
