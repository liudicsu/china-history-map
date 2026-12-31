/** TR-199 (P2-3): clarify modern borders are reference basemap only, not historical jurisdiction. */
export const MODERN_BORDER_REFERENCE_NOTICE = '现代国界仅作参考底图，不代表历史管辖范围。';

/** Exact TASKS 2.4 / DATA §3.4 disclaimer for modern admin boundaries vs names. */
export const MODERN_ADMIN_BOUNDARY_NOTICE = '今界为 2017 年近似，名称为 2024 年';

export const AI_NOTICE_TEXT =
  '本站文字内容由 AI 生成，已按所列出处核对，仍可能有误。这是个人学习用地图，不是官方审定地图（未送审、无审图号）。疆域等主要依据谭其骧《中国历史地图集》与 CHGIS 等整理；底图署名见地图角。不能据此宣称上游许可或授权已清。' +
  MODERN_BORDER_REFERENCE_NOTICE +
  MODERN_ADMIN_BOUNDARY_NOTICE;

export function resolveAttributionHref(baseUrl: string = import.meta.env.BASE_URL ?? '/'): string {
  const normalized = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${normalized}data/ATTRIBUTION.md`;
}

export function AiNotice() {
  return (
    <footer data-testid="ai-notice" role="contentinfo" className="ai-notice">
      <span>{AI_NOTICE_TEXT}</span>{' '}
      <a
        href={resolveAttributionHref()}
        target="_blank"
        rel="noopener noreferrer"
        className="ai-notice-link"
        data-testid="ai-notice-attribution-link"
      >
        数据来源与署名（ATTRIBUTION）
      </a>
    </footer>
  );
}

export default AiNotice;
