// Runs a worker request whenever its inputs change and returns the latest reply. Used for derived views that are
// too slow for the UI thread on big projects (D22, M12). Replies to superseded requests are dropped.
import { useEffect, useRef, useState } from 'react';

/**
 * `keepPrevious`: keep showing the last value while a new one is computed (e.g. toggling export sections), instead
 * of going back to `null` (which views render as a placeholder).
 */
export function useWorkerQuery<T>(run: () => Promise<T>, deps: unknown[], keepPrevious = false): T | null {
  const [value, setValue] = useState<T | null>(null);
  const seq = useRef(0);
  useEffect(() => {
    const mine = ++seq.current;
    if (!keepPrevious) setValue(null);
    run().then(
      (v) => mine === seq.current && setValue(v),
      () => mine === seq.current && setValue(null),
    );
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return value;
}
