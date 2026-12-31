import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useCompareSession } from '../../src/modes/compare/store';

vi.mock('../../src/modes/compare/CompareMapPane', () => ({
  CompareMapPane: ({ testId, label }: { testId: string; label: string }) =>
    createElement('div', { 'data-testid': testId }, label),
}));

import {
  SwipeOverlay,
  formatSwipeValueText,
  handleSwipeSliderKey,
} from '../../src/modes/compare/SwipeOverlay';

function sendKey(key: string) {
  let prevented = false;
  let stopped = false;
  const handled = handleSwipeSliderKey(
    {
      key,
      preventDefault() {
        prevented = true;
      },
      stopPropagation() {
        stopped = true;
      },
    },
    {
      nudgePos: useCompareSession.getState().nudgePos,
      setPos: useCompareSession.getState().setPos,
    },
  );
  return { handled, prevented, stopped, pos: useCompareSession.getState().pos };
}

describe('P2-4 SwipeOverlay slider keyboard accessibility & aria-valuetext', () => {
  beforeEach(() => {
    useCompareSession.setState({
      active: true,
      yearA: 955,
      yearB: 1111,
      cmp: 'swipe',
      pos: 0.5,
    });
  });

  it('renders readable Chinese aria-valuetext on role=slider handle', () => {
    const html = renderToStaticMarkup(createElement(SwipeOverlay));
    expect(html).toContain('role="slider"');
    expect(html).toContain('aria-valuemin="0"');
    expect(html).toContain('aria-valuemax="100"');
    expect(html).toContain('aria-valuenow="50"');
    expect(html).toContain('aria-valuetext="左侧 955 年占 50%，右侧 1111 年占 50%"');
  });

  it('handles Home, End, PageUp, PageDown, ArrowLeft, ArrowRight with clamping and preventDefault', () => {
    const r1 = sendKey('PageUp');
    expect(r1).toMatchObject({ handled: true, prevented: true, stopped: true });
    expect(Math.round(r1.pos * 100)).toBe(60);
    expect(formatSwipeValueText(955, 1111, r1.pos)).toBe('左侧 955 年占 60%，右侧 1111 年占 40%');

    const r2 = sendKey('PageDown');
    expect(r2).toMatchObject({ handled: true, prevented: true, stopped: true });
    expect(Math.round(r2.pos * 100)).toBe(50);

    const rHome = sendKey('Home');
    expect(rHome).toMatchObject({ handled: true, prevented: true, stopped: true, pos: 0 });
    expect(formatSwipeValueText(955, 1111, rHome.pos)).toBe(
      '左侧 955 年占 0%，右侧 1111 年占 100%',
    );

    // Clamp at 0%
    const rUnder = sendKey('PageDown');
    expect(rUnder.pos).toBe(0);

    const rEnd = sendKey('End');
    expect(rEnd).toMatchObject({ handled: true, prevented: true, stopped: true, pos: 1 });
    expect(formatSwipeValueText(955, 1111, rEnd.pos)).toBe('左侧 955 年占 100%，右侧 1111 年占 0%');

    // Clamp at 100%
    const rOver = sendKey('PageUp');
    expect(rOver.pos).toBe(1);

    const rLeft = sendKey('ArrowLeft');
    expect(Math.round(rLeft.pos * 100)).toBe(95);

    const rRight = sendKey('ArrowRight');
    expect(Math.round(rRight.pos * 100)).toBe(100);

    // Unrelated key does not preventDefault
    const rOther = sendKey('Tab');
    expect(rOther).toMatchObject({ handled: false, prevented: false, stopped: false });
  });
});
