const TOKEN_KEY = "magic-inventory:token";

/** Persistencia del token de sesión en localStorage — la única parte de la
 * autenticación que es específica de web (una futura app React Native usaría
 * AsyncStorage/SecureStore en su lugar). */
export const authStorage = {
  getToken(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  },
  setToken(token: string): void {
    localStorage.setItem(TOKEN_KEY, token);
  },
  clearToken(): void {
    localStorage.removeItem(TOKEN_KEY);
  },
};
