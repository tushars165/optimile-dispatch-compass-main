import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { accessBlockReason, fetchAccess, signOut as apiSignOut, type Access } from "./api";

interface AuthContextValue extends Access {
  session: Session | null;
  loading: boolean;
  error: string | null;
  configured: boolean;
  refresh: () => Promise<Access | null>;
  signOut: () => Promise<void>;
}

const EMPTY_ACCESS: Access = { profile: null, roles: [], tenant: null };

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [access, setAccess] = useState<Access>(EMPTY_ACCESS);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);

  const loadAccess = useCallback(async (next: Session | null) => {
    if (!next) {
      setAccess(EMPTY_ACCESS);
      return null;
    }
    try {
      const loaded = await fetchAccess(next.user.id);
      const blocked = accessBlockReason(loaded);
      if (blocked) {
        await supabase.auth.signOut();
        setError(blocked);
        setAccess(EMPTY_ACCESS);
        return null;
      }
      setAccess(loaded);
      setError(null);
      return loaded;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load your account");
      setAccess(EMPTY_ACCESS);
      return null;
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await loadAccess(data.session);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        // supabase-js deadlocks if its own calls are awaited inside this callback
        setTimeout(() => void loadAccess(next), 0);
      }
    });
    return () => listener.subscription.unsubscribe();
  }, [loadAccess]);

  const refresh = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    setSession(data.session);
    return loadAccess(data.session);
  }, [loadAccess]);

  const signOut = useCallback(async () => {
    try {
      await apiSignOut();
    } finally {
      setSession(null);
      setAccess(EMPTY_ACCESS);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        ...access,
        session,
        loading,
        error,
        configured: isSupabaseConfigured,
        refresh,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
