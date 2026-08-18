import { useEffect, useRef } from "react";
import { config } from "../lib/config";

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
 * Botón "Iniciar sesión con Google" (Google Identity Services). El script se
 * carga de forma async/defer desde index.html, así que puede no estar listo
 * todavía al montar este componente — se reintenta hasta que aparezca.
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
        theme: "filled_black",
        size: "large",
        shape: "pill",
        text: "continue_with",
        width: 280,
      });
    }

    tryRender();
    return () => {
      cancelled = true;
      clearTimeout(retryTimer);
    };
  }, [onCredential]);

  return <div ref={containerRef} />;
}
