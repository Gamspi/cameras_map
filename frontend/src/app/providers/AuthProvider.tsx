import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getAccessToken, onAuthCleared } from "@shared/api";

export interface AuthContextValue {
  isAuthenticated: boolean;
  refreshAuthState: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const queryClient = useQueryClient();
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() =>
    Boolean(getAccessToken()),
  );

  const refreshAuthState = useCallback(() => {
    setIsAuthenticated(Boolean(getAccessToken()));
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthCleared(() => {
      setIsAuthenticated(false);
      queryClient.clear();
    });

    const handleStorage = () => {
      const next = Boolean(getAccessToken());
      setIsAuthenticated(next);
      if (!next) {
        queryClient.clear();
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => {
      unsubscribe();
      window.removeEventListener("storage", handleStorage);
    };
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      isAuthenticated,
      refreshAuthState,
    }),
    [isAuthenticated, refreshAuthState],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
