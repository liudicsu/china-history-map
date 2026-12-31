import { Component, type ReactNode } from 'react';
import { resetFailedLazy } from '@/app/retryable-lazy';

export type ErrorBoundaryProps = {
  children: ReactNode;
  title?: string;
  description?: string;
  variant?: 'map' | 'panel' | 'inline';
  resetKey?: string | number | null;
  fallbackClassName?: string;
  onReset?: () => void;
};

type ErrorBoundaryState = {
  hasError: boolean;
  message: string | null;
  error?: unknown;
};

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = {
    hasError: false,
    message: null,
  };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const message = error instanceof Error && error.message ? error.message : null;
    return { hasError: true, message, error };
  }

  override componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      resetFailedLazy(this.state.error);
      this.setState({ hasError: false, message: null, error: undefined });
    }
  }

  override componentWillUnmount(): void {
    // 关闭失败面板后再次打开，也应重新加载，而不是复用上次的拒绝结果。
    if (this.state.hasError) {
      resetFailedLazy(this.state.error);
    }
  }

  private handleRetry = (): void => {
    resetFailedLazy(this.state.error);
    this.setState({ hasError: false, message: null, error: undefined });
    this.props.onReset?.();
  };

  private handleReload = (): void => {
    if (typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
      window.location.reload();
    }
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
        className={[
          'error-boundary-fallback',
          `error-boundary-${variant}`,
          this.props.fallbackClassName,
        ]
          .filter(Boolean)
          .join(' ')}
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
