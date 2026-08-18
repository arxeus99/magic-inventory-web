import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { apiClient } from "./apiClient";
import { authStorage } from "./authStorage";
import type { LoginRequest, RegisterRequest, UserDTO, VerifyEmailRequest } from "./api";

interface AuthContextValue {
  user: UserDTO | null;
  /** Todavía comprobando si el token guardado sigue siendo válido. */
  isLoading: boolean;
  register: (input: RegisterRequest) => Promise<void>;
  verifyEmail: (input: VerifyEmailRequest) => Promise<void>;
  resendCode: (email: string) => Promise<void>;
  login: (input: LoginRequest) => Promise<void>;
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

  function applySession(token: string, user: UserDTO) {
    authStorage.setToken(token);
    apiClient.setToken(token);
    setUser(user);
  }

  async function register(input: RegisterRequest) {
    await apiClient.register(input);
  }

  async function verifyEmail(input: VerifyEmailRequest) {
    const { token, user } = await apiClient.verifyEmail(input);
    applySession(token, user);
  }

  async function resendCode(email: string) {
    await apiClient.resendCode({ email });
  }

  async function login(input: LoginRequest) {
    const { token, user } = await apiClient.login(input);
    applySession(token, user);
  }

  function logout() {
    authStorage.clearToken();
    apiClient.setToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, isLoading, register, verifyEmail, resendCode, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  return ctx;
}
