import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { GoogleSignInButton } from "../components/GoogleSignInButton";
import { ApiError } from "../lib/api";
import { useAuth } from "../lib/AuthContext";

export function LoginPage() {
  const navigate = useNavigate();
  const { loginWithGoogle } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleCredential(idToken: string) {
    setError(null);
    setBusy(true);
    try {
      await loginWithGoogle(idToken);
      navigate("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo iniciar sesión con Google.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="card-surface auth-card">
        <div className="auth-card__brand">
          <span>🧙</span> Magic Inventory
        </div>
        <h1 style={{ fontSize: "1.3rem", margin: 0 }}>Inicia sesión</h1>
        <p className="card-meta" style={{ margin: 0 }}>
          Tu inventario, mazos y buscados son solo tuyos — entra con tu cuenta de Google.
        </p>

        <div style={{ display: "flex", justifyContent: "center", padding: "0.5rem 0" }}>
          <GoogleSignInButton onCredential={handleCredential} />
        </div>

        {busy && <p className="card-meta">Entrando…</p>}
        {error && <p className="state-message state-message--error">{error}</p>}
      </div>
    </div>
  );
}
