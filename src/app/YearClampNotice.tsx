import { YEAR_RANGE, type YearClampInfo } from '@/map/url';

export interface YearClampNoticeProps {
  info: YearClampInfo | null;
  onDismiss: () => void;
}

/**
 * TR-198 (P1-2)：当 URL ?t= 超出本站地图覆盖范围（907–1368）被夹紧时，
 * 展示温和、可关闭的中文轻提示，不阻断交互、不影响正常年份浏览。
 */
export function YearClampNotice({ info, onDismiss }: YearClampNoticeProps) {
  if (!info) return null;
  return (
    <div
      className="year-clamp-notice"
      role="status"
      aria-live="polite"
      data-testid="year-clamp-notice"
      data-requested-year={info.requestedYear}
      data-clamped-year={info.clampedYear}
    >
      <span className="year-clamp-notice-text">
        本站地图覆盖 {YEAR_RANGE[0]}–{YEAR_RANGE[1]} 年（请求年份 {info.requestedYear}{' '}
        年超出范围），已定位到 {info.clampedYear} 年。
      </span>
      <button
        type="button"
        className="year-clamp-notice-close"
        data-testid="year-clamp-notice-close"
        aria-label="关闭年份范围提示"
        onClick={onDismiss}
      >
        ✕
      </button>
    </div>
  );
}
