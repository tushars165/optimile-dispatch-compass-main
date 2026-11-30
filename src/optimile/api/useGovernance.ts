import { useCallback, useEffect, useState } from "react";
import { loadGovernance, type GovernanceData } from "./governance";

const REFRESH_MS = 30_000;

// Governance read model for the Operations Manager screens, refreshed every
// 30 seconds so new escalations and response-window countdowns stay current.
export function useGovernance() {
  const [data, setData] = useState<GovernanceData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setData(await loadGovernance());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load governance data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  return { data, error, loading, refresh };
}
