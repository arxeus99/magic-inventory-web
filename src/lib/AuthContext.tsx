import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { apiClient } from "./apiClient";
import { authStorage } from "./authStorage";
import type { UserDTO } from "./api";

interface AuthContextValue {
  user: UserDTO | null;
  /** Todavía comprobando si el token guardado sigue siendo válido. */
  isLoading: boolean;
  loginWithGoogle: (idToken: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserDTO | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const token = authStorage.getToken();
    if (!token) {
      setIsLoading(false);
      return;
    }
    apiClient
      .getMe()
      .then(({ user }) => setUser(user))
      .catch(() => {
        authStorage.clearToken();
        apiClient.setToken(null);
      })
      .finally(() => setIsLoading(false));
  }, []);

  async function loginWithGoogle(idToken: string) {
    const { token, user } = await apiClient.loginWithGoogle({ idToken });
    authStorage.setToken(token);
    apiClient.setToken(token);
    setUser(user);
  }

  function logout() {
    authStorage.clearToken();
    apiClient.setToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, isLoading, loginWithGoogle, logout }}>{children}</AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  return ctx;
}
