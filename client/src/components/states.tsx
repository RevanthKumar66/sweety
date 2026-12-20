import type { ReactNode } from 'react';
import { Illustration } from './illustrations';
import { AlertIcon, RefreshIcon } from './icons';

export function Skeleton({ rows = 4, label }: { rows?: number; label: string }) {
  return (
    <div className="skeleton-group" role="status" aria-live="polite" aria-label={label}>
      <span className="visually-hidden">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div className="skeleton-row" key={index} aria-hidden="true" />
      ))}
    </div>
  );
}

export function EmptyState({
  kind,
  title,
  message,
  action,
  compact = false,
  className,
}: {
  kind: 'first' | 'filtered' | 'report' | 'failure';
  title: string;
  message: string;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={['empty-state', compact ? 'empty-state-compact' : '', className ?? '']
        .filter(Boolean)
        .join(' ')}
    >
      <Illustration kind={kind} />
      <h2>{title}</h2>
      <p>{message}</p>
      {action ? <div className="empty-actions">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
  title = 'Something went wrong',
}: {
  message: string;
  onRetry?: () => void;
  title?: string;
}) {
  return (
    <div className="empty-state error-state" role="alert">
      <Illustration kind="failure" />
      <h2>
        <AlertIcon size={20} />
        <span>{title}</span>
      </h2>
      <p>{message}</p>
      {onRetry ? (
        <button type="button" className="button button-secondary" onClick={onRetry}>
          <RefreshIcon size={18} />
          Try again
        </button>
      ) : null}
    </div>
  );
}
