import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, hasSessionHint, refreshSession, setSession } from "../api/client";
import type { Session, User } from "../api/types";

interface AuthContextValue {
  user: User | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (data: { name: string; email: string; password: string; role: "applicant" | "recruiter"; companyName?: string }) => Promise<void>;
  logout: () => Promise<void>;
}
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(!hasSessionHint());
  const queryClient = useQueryClient();
  useEffect(() => {
    let active = true;
    if (hasSessionHint()) {
      refreshSession().then((session) => { if (active) setUser(session.user); })
        .catch(() => { setSession(null); })
        .finally(() => { if (active) setReady(true); });
    }
    const expired = () => { setUser(null); queryClient.clear(); };
    window.addEventListener("pathway:session-expired", expired);
    return () => { active = false; window.removeEventListener("pathway:session-expired", expired); };
  }, [queryClient]);
  const accept = useCallback((session: Session) => {
    setSession(session);
    queryClient.clear();
    setUser(session.user);
  }, [queryClient]);
  const login = async (email: string, password: string) => {
    const session = await api<Session>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
    accept(session);
    return session.user;
  };
  const register: AuthContextValue["register"] = async (data) => {
    accept(await api<Session>("/auth/register", { method: "POST", body: JSON.stringify(data) }));
  };
  const logout = async () => {
    try { await api<void>("/auth/logout", { method: "POST", body: "{}" }, false); }
    finally { setSession(null); setUser(null); queryClient.clear(); }
  };
  return <AuthContext.Provider value={{ user, ready, login, register, logout }}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("AuthProvider is required");
  return value;
}
