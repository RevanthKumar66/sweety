import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertIcon, RefreshIcon } from './icons';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  failed: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Sweety could not display this screen.', error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="initialization">
        <div className="empty-state error-state" role="alert">
          <h1>
            <AlertIcon size={20} />
            <span>Something went wrong</span>
          </h1>
          <p>This screen couldn’t be displayed. Reload the page to try again.</p>
          <button
            type="button"
            className="button button-secondary"
            onClick={() => window.location.reload()}
          >
            <RefreshIcon size={18} />
            Reload page
          </button>
        </div>
      </main>
    );
  }
}
