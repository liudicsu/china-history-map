import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { YearClampNotice } from '@/app/YearClampNotice';
import { parseYearClampInfo } from '@/map/url';

function findCloseButton(node: unknown): { onClick?: () => void } | null {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const hit = findCloseButton(item);
      if (hit) return hit;
    }
    return null;
  }
  const el = node as ReactElement<{
    'data-testid'?: string;
    onClick?: () => void;
    children?: unknown;
  }>;
  if (el.props?.['data-testid'] === 'year-clamp-notice-close') return el.props;
  return findCloseButton(el.props?.children);
}

describe('TR-198 P1-2 — URL year clamp parsing & dismissible notice', () => {
  it('detects out-of-range ?t= values and clamps to 907 or 1368', () => {
    expect(parseYearClampInfo('?t=800')).toEqual({ requestedYear: 800, clampedYear: 907 });
    expect(parseYearClampInfo('?t=-221')).toEqual({ requestedYear: -221, clampedYear: 907 });
    expect(parseYearClampInfo('?t=1644')).toEqual({ requestedYear: 1644, clampedYear: 1368 });
    expect(parseYearClampInfo('?m=period&t=1369')).toEqual({
      requestedYear: 1369,
      clampedYear: 1368,
    });
  });

  it('returns null for in-range years, missing t, or invalid t', () => {
    expect(parseYearClampInfo('?t=907')).toBeNull();
    expect(parseYearClampInfo('?t=1111')).toBeNull();
    expect(parseYearClampInfo('?t=1368')).toBeNull();
    expect(parseYearClampInfo('')).toBeNull();
    expect(parseYearClampInfo('?t=abc')).toBeNull();
  });

  it('renders mild Chinese notice when clamped and invokes onDismiss on close click', () => {
    const onDismiss = vi.fn();
    const element = YearClampNotice({
      info: { requestedYear: 265, clampedYear: 907 },
      onDismiss,
    });
    const html = renderToStaticMarkup(element as ReactElement);
    expect(html).toContain('data-testid="year-clamp-notice"');
    expect(html).toContain('907–1368');
    expect(html).toContain('已定位到 907 年');
    expect(html).toContain('role="status"');

    const closeBtn = findCloseButton(element);
    expect(closeBtn?.onClick).toBeTypeOf('function');
    closeBtn?.onClick?.();
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('renders nothing when info is null (in-range normal browsing)', () => {
    const html = renderToStaticMarkup(
      createElement(YearClampNotice, { info: null, onDismiss: vi.fn() }),
    );
    expect(html).toBe('');
  });
});
