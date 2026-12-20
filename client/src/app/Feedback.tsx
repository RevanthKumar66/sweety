import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CheckIcon } from '../components/icons';
import { FeedbackContext } from './feedbackContext';

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const announce = useCallback((next: string) => {
    setMessage(next);
    if (timer.current !== undefined) {
      window.clearTimeout(timer.current);
    }
    timer.current = window.setTimeout(() => {
      setMessage(null);
    }, 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (timer.current !== undefined) {
        window.clearTimeout(timer.current);
      }
    };
  }, []);

  const value = useMemo(() => ({ announce }), [announce]);

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      <div className="toast-region" role="status" aria-live="polite" aria-atomic="true">
        {message ? (
          <div className="toast">
            <CheckIcon size={18} />
            <span>{message}</span>
          </div>
        ) : null}
      </div>
    </FeedbackContext.Provider>
  );
}
