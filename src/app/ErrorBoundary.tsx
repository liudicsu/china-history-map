import { Component, type ReactNode } from 'react';
import { resetFailedLazy } from '@/app/retryable-lazy';

export type ErrorBoundaryProps = {
  children: ReactNode;
  title?: string;
  description?: string;
  variant?: 'map' | 'panel' | 'inline' | 'overlay';
  resetKey?: string | number | null;
  fallbackClassName?: string;
  onReset?: () => void;
  onDismiss?: () => void;
};

type ErrorBoundaryState = {
  hasError: boolean;
  message: string | null;
  error?: unknown;
};

/** TR-233 P1-1：收敛原始 JS 英文异常信息，界面只展示自然中文提示。 */
export function formatFriendlyErrorMessage(error: unknown): string | null {
  const raw = error instanceof Error ? error.message.trim() : '';
  if (!raw) return null;
  if (/[A-Za-z]{3,}/.test(raw)) {
    return /fetch|module|chunk|network|load|import/i.test(raw)
      ? '离线或网络波动，未能加载该模块。'
      : '模块加载异常，请重试或关闭。';
  }
  return raw;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  private escBound = false;

  override state: ErrorBoundaryState = {
    hasError: false,
    message: null,
  };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { hasError: true, message: formatFriendlyErrorMessage(error), error };
  }

  override componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.clearError();
      return;
    }
    this.syncEsc(this.state.hasError && Boolean(this.props.onDismiss));
  }

  override componentWillUnmount(): void {
    this.syncEsc(false);
    // 关闭失败面板后再次打开，也应重新加载，而不是复用上次的拒绝结果。
    if (this.state.hasError) {
      resetFailedLazy(this.state.error);
    }
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && this.state.hasError && this.props.onDismiss) {
      e.preventDefault();
      this.handleDismiss();
    }
  };

  private syncEsc(on: boolean): void {
    if (typeof window === 'undefined' || on === this.escBound) return;
    if (on) window.addEventListener('keydown', this.handleKeyDown);
    else window.removeEventListener('keydown', this.handleKeyDown);
    this.escBound = on;
  }

  private clearError(): void {
    resetFailedLazy(this.state.error);
    this.syncEsc(false);
    this.setState({ hasError: false, message: null, error: undefined });
  }

  private handleRetry = (): void => {
    this.clearError();
    this.props.onReset?.();
  };

  private handleDismiss = (): void => {
    this.clearError();
    this.props.onDismiss?.();
  };

  private handleReload = (): void => {
    if (typeof window !== 'undefined') window.location?.reload?.();
  };

  override render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const variant = this.props.variant ?? 'panel';
    const title = this.props.title ?? '模块加载失败';
    const description =
      this.props.description ??
      '可能是网络连接波动、离线未缓存该模块或站点已更新，请重试或刷新页面。';

    return (
      <div
        role="alert"
        className={`error-boundary-fallback error-boundary-${variant}${this.props.fallbackClassName ? ` ${this.props.fallbackClassName}` : ''}`}
        data-testid="error-boundary-fallback"
      >
        <div className="error-boundary-card">
          <h2 className="error-boundary-title">{title}</h2>
          <p className="error-boundary-desc">{description}</p>
          {this.state.message ? (
            <p className="error-boundary-detail" data-testid="error-boundary-detail">
              {this.state.message}
            </p>
          ) : null}
          <div className="error-boundary-actions">
            <button
              type="button"
              className="error-boundary-btn error-boundary-btn-primary"
              data-testid="error-boundary-retry"
              onClick={this.handleRetry}
            >
              重试
            </button>
            {this.props.onDismiss ? (
              <button
                type="button"
                className="error-boundary-btn"
                data-testid="error-boundary-dismiss"
                onClick={this.handleDismiss}
              >
                关闭
              </button>
            ) : null}
            <button
              type="button"
              className="error-boundary-btn"
              data-testid="error-boundary-reload"
              onClick={this.handleReload}
            >
              刷新页面
            </button>
          </div>
        </div>
      </div>
    );
  }
}
