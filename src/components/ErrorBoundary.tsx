import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallbackTitle?: string;
  resetKey?: string | number;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  declare props: Readonly<ErrorBoundaryProps>;
  declare state: ErrorBoundaryState;
  declare setState: (
    nextState:
      | ErrorBoundaryState
      | ((prevState: Readonly<ErrorBoundaryState>) => ErrorBoundaryState)
  ) => void;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('UI ErrorBoundary caught an error:', error, info.componentStack);
  }

  handleRetry = (): void => {
    this.setState({ hasError: false });
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          dir="rtl"
          className="clay-card max-w-lg mx-auto my-8 p-6 sm:p-8 text-center space-y-4"
        >
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-700">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-extrabold text-[#26354D]">
              {this.props.fallbackTitle || 'در نمایش این بخش مشکلی پیش آمد'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 font-medium leading-relaxed">
              نگران نباش! اطلاعات و پیشرفت تو محفوظ است. می‌توانی دوباره این بخش را باز کنی.
            </p>
          </div>
          <button
            type="button"
            onClick={this.handleRetry}
            className="clay-btn-primary inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl text-sm font-bold cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>تلاش دوباره</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
