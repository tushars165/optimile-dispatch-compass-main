import { useCallback, useEffect, useState } from "react";
import { loadOpsSnapshot, type OpsSnapshot } from "./operations";

const REFRESH_MS = 60_000;

// Today's operations snapshot, refreshed every minute so countdowns stay live.
export function useOpsSnapshot() {
  const [snapshot, setSnapshot] = useState<OpsSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setSnapshot(await loadOpsSnapshot());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load operations data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  return { snapshot, error, loading, refresh };
}
