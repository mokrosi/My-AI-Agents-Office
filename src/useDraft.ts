import { useCallback, useState } from 'react';

const drafts = new Map<string, unknown>();

/** `useState` whose value survives the view being unmounted (tab switches) for this page load. */
export function useDraft<T>(key: string, initial: T): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => (drafts.has(key) ? (drafts.get(key) as T) : initial));
  const set = useCallback(
    (next: T) => {
      drafts.set(key, next);
      setValue(next);
    },
    [key],
  );
  return [value, set];
}
