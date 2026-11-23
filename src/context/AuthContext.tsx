import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type UserRole = "donor" | "family" | "admin" | "lgu";

interface AuthUser {
  name: string;
  role: UserRole;
}

interface AuthContextValue {
  user: AuthUser | null;
  signIn: (role: UserRole, name: string) => void;
  signOut: () => void;
}

const STORAGE_KEY = "transparelief.auth-user";
const AuthContext = createContext<AuthContextValue | null>(null);

function readUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  try {
    const value = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null") as AuthUser | null;
    return value && ["donor", "family", "admin", "lgu"].includes(value.role) ? value : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(readUser);

  useEffect(() => {
    if (user) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    else window.localStorage.removeItem(STORAGE_KEY);
  }, [user]);

  function signIn(role: UserRole, name: string) {
    setUser({ role, name: name.trim() || (role === "donor" ? "Community donor" : role === "family" ? "Affected family" : role === "lgu" ? "LGU officer" : "Administrator") });
  }

  function signOut() {
    setUser(null);
  }

  return <AuthContext.Provider value={{ user, signIn, signOut }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
