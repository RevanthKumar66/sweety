import { createContext, useContext } from 'react';

export interface DataRevisionValue {
  revision: number;
  refresh: () => void;
}

export const DataRevisionContext = createContext<DataRevisionValue>({
  revision: 0,
  refresh: () => undefined,
});

export function useDataRevision(): DataRevisionValue {
  return useContext(DataRevisionContext);
}
