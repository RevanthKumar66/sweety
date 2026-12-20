import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { DataRevisionContext } from './dataRevisionContext';

export function DataRevisionProvider({ children }: { children: ReactNode }) {
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => {
    setRevision((value) => value + 1);
  }, []);
  const value = useMemo(() => ({ revision, refresh }), [revision, refresh]);
  return <DataRevisionContext.Provider value={value}>{children}</DataRevisionContext.Provider>;
}
