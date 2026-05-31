"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";
import { useRouter } from "next/navigation";

interface User {
  id: string;
  email: string;
  display_name: string;
  avatar_url: string;
  provider: string;
  created_at: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (token: string, user: User) => void;
  logout: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  token: null,
  login: () => {},
  logout: () => {},
  isAuthenticated: false,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    const stored = localStorage.getItem("cinevibe_token");
    const userData = localStorage.getItem("cinevibe_user");
    if (stored && userData) {
      try {
        setToken(stored);
        setUser(JSON.parse(userData));
      } catch {
        localStorage.removeItem("cinevibe_token");
        localStorage.removeItem("cinevibe_user");
      }
    }
  }, []);

  const login = useCallback((token: string, user: User) => {
    localStorage.setItem("cinevibe_token", token);
    localStorage.setItem("cinevibe_user", JSON.stringify(user));
    setToken(token);
    setUser(user);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem("cinevibe_token");
    localStorage.removeItem("cinevibe_user");
    setToken(null);
    setUser(null);
    router.push("/login");
  }, [router]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        login,
        logout,
        isAuthenticated: !!token && !!user,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
