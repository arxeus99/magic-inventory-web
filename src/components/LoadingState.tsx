export function LoadingState({ label = "Cargando…" }: { label?: string }) {
  return <p className="state-message">{label}</p>;
}

export function ErrorState({ message }: { message: string }) {
  return <p className="state-message state-message--error">{message}</p>;
}
