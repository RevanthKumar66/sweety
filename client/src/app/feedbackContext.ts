import { createContext, useContext } from 'react';

export interface FeedbackValue {
  announce: (message: string) => void;
}

export const FeedbackContext = createContext<FeedbackValue>({ announce: () => undefined });

export function useFeedback(): FeedbackValue {
  return useContext(FeedbackContext);
}
