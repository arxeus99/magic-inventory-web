import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ApiError } from "../lib/api";
import { useAuth } from "../lib/AuthContext";

export function VerifyEmailPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { verifyEmail, resendCode } = useAuth();

  const [email, setEmail] = useState(searchParams.get("email") ?? "");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      await verifyEmail({ email: email.trim(), code: code.trim() });
      navigate("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo verificar el código.");
    } finally {
      setBusy(false);
    }
  }

  async function handleResend() {
    if (!email.trim()) {
      setError("Escribe tu email para poder reenviarte el código.");
      return;
    }
    setError(null);
    setInfo(null);
    setResending(true);
    try {
      await resendCode(email.trim());
      setInfo("Te enviamos un código nuevo.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo reenviar el código.");
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="card-surface auth-card">
        <div className="auth-card__brand">
          <span>🧙</span> Magic Inventory
        </div>
        <h1 style={{ fontSize: "1.3rem", margin: 0 }}>Verifica tu email</h1>
        <p className="card-meta" style={{ margin: 0 }}>
          Te enviamos un código de 6 cifras. Caduca a los 15 minutos.
        </p>

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="code">Código</label>
            <input
              id="code"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </div>

          {error && <p className="state-message state-message--error">{error}</p>}
          {info && <p className="card-meta">{info}</p>}

          <button type="submit" className="btn" disabled={busy}>
            {busy ? "Verificando…" : "Verificar"}
          </button>
          <button type="button" className="btn btn-secondary" disabled={resending} onClick={handleResend}>
            {resending ? "Enviando…" : "Reenviar código"}
          </button>
        </form>

        <p className="auth-card__footer">
          <Link to="/login">Volver a iniciar sesión</Link>
        </p>
      </div>
    </div>
  );
}
