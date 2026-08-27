import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { apiClient } from "./apiClient";
import { authStorage } from "./authStorage";
import { ApiError, type UserDTO } from "./api";

interface AuthContextValue {
  user: UserDTO | null;
  /** Todavía comprobando si el token guardado sigue siendo válido. */
  isLoading: boolean;
  loginWithGoogle: (idToken: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const RETRY_DELAYS_MS = [1000, 3000, 8000, 15000];

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * El plan gratuito de Render "duerme" la API tras 15 min sin tráfico — la primera
 * petición tras eso puede tardar bastante en responder mientras arranca de nuevo
 * (o fallar una vez con un 502/503 mientras el proceso todavía no escucha). Eso NO
 * significa que el token guardado sea inválido, así que reintentamos con backoff
 * en vez de cerrar la sesión a la primera; solo un 401 real (el servidor sí
 * respondió, y dice que el token no vale) debe forzar un login nuevo.
 */
async function getMeWithRetry(): Promise<Awaited<ReturnType<typeof apiClient.getMe>>> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await apiClient.getMe();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) throw err;
      if (attempt >= RETRY_DELAYS_MS.length) throw err;
      await sleep(RETRY_DELAYS_MS[attempt]);
    }
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserDTO | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const token = authStorage.getToken();
    if (!token) {
      setIsLoading(false);
      return;
    }
    getMeWithRetry()
      .then(({ user }) => setUser(user))
      .catch((err) => {
        // Solo un 401 (token realmente inválido/expirado) cierra la sesión. Cualquier
        // otro fallo persistente (servidor inalcanzable) deja el token intacto —
        // el usuario seguirá viendo el login, pero no pierde la sesión guardada:
        // al recargar con la API ya despierta, entrará sin volver a autenticarse.
        if (err instanceof ApiError && err.status === 401) {
          authStorage.clearToken();
          apiClient.setToken(null);
        }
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
