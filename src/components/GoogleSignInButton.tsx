import { useEffect, useRef } from "react";
import { config } from "../lib/config";

const BUTTON_WIDTH = 280;
const BUTTON_HEIGHT = 44;

interface GoogleCredentialResponse {
  credential: string;
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (options: {
            client_id: string;
            callback: (response: GoogleCredentialResponse) => void;
          }) => void;
          renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
        };
      };
    };
  }
}

/**
 * Botón "Iniciar sesión con Google". Google Identity Services solo permite temas
 * prefijados (outline/filled_blue/filled_black) y en algunos navegadores móviles
 * ese botón se renderiza con fondo blanco pase lo que pase — así que dibujamos
 * nuestro propio botón con los colores de la web, y colocamos el botón real de
 * Google encima, invisible pero clicable (técnica estándar de overlay: el iframe
 * de Google es cross-origin, así que no se le puede reenviar un click por JS, hay
 * que dejar que el click del usuario le llegue directamente).
 */
export function GoogleSignInButton({ onCredential }: { onCredential: (idToken: string) => void }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout>;

    function tryRender() {
      if (cancelled) return;
      if (!window.google || !containerRef.current) {
        retryTimer = setTimeout(tryRender, 100);
        return;
      }
      window.google.accounts.id.initialize({
        client_id: config.googleClientId,
        callback: (response) => onCredential(response.credential),
      });
      window.google.accounts.id.renderButton(containerRef.current, {
        type: "standard",
        theme: "filled_black",
        size: "large",
        width: BUTTON_WIDTH,
      });
    }

    tryRender();
    return () => {
      cancelled = true;
      clearTimeout(retryTimer);
    };
  }, [onCredential]);

  return (
    <div className="google-signin" style={{ width: BUTTON_WIDTH, height: BUTTON_HEIGHT }}>
      <span className="google-signin__fake" aria-hidden="true">
        <GoogleLogo />
        Continuar con Google
      </span>
      <div ref={containerRef} className="google-signin__real" />
    </div>
  );
}

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.71v2.26h2.9c1.7-1.57 2.7-3.87 2.7-6.6z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.9-2.26c-.8.54-1.84.86-3.06.86-2.35 0-4.34-1.59-5.05-3.72H.95v2.33A9 9 0 0 0 9 18z"
      />
      <path fill="#FBBC05" d="M3.95 10.7A5.4 5.4 0 0 1 3.67 9c0-.59.1-1.17.28-1.7V4.97H.95A9 9 0 0 0 0 9c0 1.45.35 2.83.95 4.03z" />
      <path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.51.46 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .95 4.97L3.95 7.3C4.66 5.17 6.65 3.58 9 3.58z"
      />
    </svg>
  );
}
