import { useCallback, useEffect, useState } from "react";
import {
  getRecovery,
  loadOpsSnapshot,
  projectImpact,
  type OpsSnapshot,
  type RecoveryBundle,
} from "./operations";

// Everything the recovery-flow screens need: the recovery with its actions,
// escalations and commit, plus the live operation it acts on.
export function useRecovery(recoveryId: string) {
  const [bundle, setBundle] = useState<RecoveryBundle | null>(null);
  const [snapshot, setSnapshot] = useState<OpsSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [b, s] = await Promise.all([getRecovery(recoveryId), loadOpsSnapshot()]);
      setBundle(b);
      setSnapshot(s);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load recovery");
    }
  }, [recoveryId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const projection =
    bundle && snapshot ? projectImpact(snapshot, bundle.actions, bundle.policy) : null;
  return { bundle, snapshot, projection, error, refresh };
}
