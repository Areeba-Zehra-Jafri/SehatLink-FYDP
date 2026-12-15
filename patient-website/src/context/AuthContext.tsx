/* eslint-disable react-hooks/set-state-in-effect, react-refresh/only-export-components -- the context bootstrap synchronizes the account session with the backend */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { authService } from "../services/authservice";
import type { PatientUser } from "../services/authservice";
import api from "../services/api";

type AuthContextValue = { user: PatientUser | null; ready: boolean; signIn: (email: string, password: string) => Promise<void>; signOut: () => Promise<void>; reload: () => Promise<void> };
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PatientUser | null>(null);
  const [ready, setReady] = useState(false);
  const reload = useCallback(async () => {
    try { setUser(await authService.me()); }
    catch {
      try { await authService.refresh(); setUser(await authService.me()); }
      catch { setUser(null); }
    } finally { setReady(true); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  useEffect(() => { if(ready&&user)void api.post("/vault/lock").catch(()=>{}); }, [ready,user]);
  const value = useMemo<AuthContextValue>(() => ({
    user, ready,
    signIn: async (email, password) => { await authService.login(email, password); await reload(); },
    signOut: async () => { try { await authService.logout(); } finally { setUser(null); } },
    reload
  }), [user, ready, reload]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
