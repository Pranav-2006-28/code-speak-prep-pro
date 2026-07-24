import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { User } from "@/types";
import * as AuthAPI from "@/lib/api/auth";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: AuthAPI.RegisterPayload) => Promise<void>;
  logout: () => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    const u = await AuthAPI.me();
    setUser(u);
  };

  useEffect(() => {
    refresh().finally(() => setLoading(false));
  }, []);

  const value: AuthContextValue = {
    user,
    loading,
    refresh,
    login: async (email, password) => {
      const s = await AuthAPI.login(email, password);
      setUser(s.user);
    },
    register: async (payload) => {
      const s = await AuthAPI.register(payload);
      setUser(s.user);
    },
    logout: () => {
      AuthAPI.logout();
      setUser(null);
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}