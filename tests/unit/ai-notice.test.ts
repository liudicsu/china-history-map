import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  AI_NOTICE_TEXT,
  AiNotice,
  MODERN_ADMIN_BOUNDARY_NOTICE,
  MODERN_BORDER_REFERENCE_NOTICE,
  resolveAttributionHref,
} from '@/app/AiNotice';

describe('AiNotice (TR-199 P2-3)', () => {
  it('renders modern border reference disclaimer and preserves modern admin boundary notice', () => {
    const html = renderToStaticMarkup(createElement(AiNotice));
    expect(html).toContain('data-testid="ai-notice"');
    expect(html).toContain(MODERN_BORDER_REFERENCE_NOTICE);
    expect(html).toContain('现代国界仅作参考底图，不代表历史管辖范围');
    expect(html).toContain(MODERN_ADMIN_BOUNDARY_NOTICE);
    expect(AI_NOTICE_TEXT.endsWith(MODERN_ADMIN_BOUNDARY_NOTICE)).toBe(true);
  });

  it('renders a link to data/ATTRIBUTION.md respecting base URL', () => {
    const html = renderToStaticMarkup(createElement(AiNotice));
    expect(html).toContain('data-testid="ai-notice-attribution-link"');
    expect(html).toContain('data/ATTRIBUTION.md');
    expect(resolveAttributionHref('/china-history-map/')).toBe(
      '/china-history-map/data/ATTRIBUTION.md',
    );
    expect(resolveAttributionHref('/china-history-map')).toBe(
      '/china-history-map/data/ATTRIBUTION.md',
    );
    expect(resolveAttributionHref('/')).toBe('/data/ATTRIBUTION.md');
  });
});
