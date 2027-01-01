import { LAZY_LOAD_FAILURE_MESSAGE, useLazyLoadNotice } from '@/app/lazy-load-notice';

/** 可关闭的轻量提示：仅在某项功能暂时打不开时出现。 */
export function LazyLoadNotice() {
  const visible = useLazyLoadNotice((s) => s.visible);
  const dismiss = useLazyLoadNotice((s) => s.dismiss);
  if (!visible) return null;
  return (
    <div role="status" className="lesson-load-error" data-testid="lazy-load-notice">
      <p>{LAZY_LOAD_FAILURE_MESSAGE}</p>
      <button type="button" data-testid="lazy-load-notice-dismiss" onClick={dismiss}>
        关闭
      </button>
    </div>
  );
}
