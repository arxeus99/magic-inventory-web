import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ErrorState, LoadingState } from "../components/LoadingState";
import { ApiError } from "../lib/api";
import { apiClient } from "../lib/apiClient";

export function MultiplayerLobbyPage() {
  const navigate = useNavigate();
  const decksQuery = useQuery({ queryKey: ["decks"], queryFn: () => apiClient.listDecks() });

  const [createDeckId, setCreateDeckId] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [joinDeckId, setJoinDeckId] = useState("");

  const createMutation = useMutation({
    mutationFn: () => apiClient.createMatch(createDeckId),
    onSuccess: ({ match }) => navigate(`/multiplayer/${match.id}`),
  });

  const joinMutation = useMutation({
    mutationFn: () => apiClient.joinMatch(joinCode.trim().toUpperCase(), joinDeckId),
    onSuccess: ({ match }) => navigate(`/multiplayer/${match.id}`),
  });

  if (decksQuery.isLoading) return <LoadingState label="Cargando mazos…" />;
  if (decksQuery.isError || !decksQuery.data) return <ErrorState message="No se pudieron cargar los mazos." />;

  const decks = decksQuery.data.decks;

  return (
    <div>
      <h1>Multijugador</h1>
      <p className="card-meta">Juega en vivo con otras personas: cada una con su propio mazo, mano y mazo ocultos.</p>

      <div style={{ display: "flex", gap: "1.5rem", flexWrap: "wrap", marginTop: "1rem" }}>
        <div className="card-surface" style={{ padding: "1rem", flex: "1 1 320px" }}>
          <h2 style={{ fontSize: "1rem", marginTop: 0 }}>Crear partida</h2>
          {decks.length === 0 ? (
            <p className="state-message">No tienes mazos todavía.</p>
          ) : (
            <>
              <select
                value={createDeckId}
                onChange={(e) => setCreateDeckId(e.target.value)}
                style={{ width: "100%", padding: "6px 8px", marginBottom: "0.75rem" }}
              >
                <option value="">Elige un mazo…</option>
                {decks.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.format === "commander" ? "Commander" : "Standard"})
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn"
                disabled={!createDeckId || createMutation.isPending}
                onClick={() => createMutation.mutate()}
              >
                {createMutation.isPending ? "Creando…" : "Crear partida"}
              </button>
              {createMutation.isError && (
                <p className="state-message state-message--error">
                  {createMutation.error instanceof ApiError ? createMutation.error.message : "No se pudo crear la partida."}
                </p>
              )}
            </>
          )}
        </div>

        <div className="card-surface" style={{ padding: "1rem", flex: "1 1 320px" }}>
          <h2 style={{ fontSize: "1rem", marginTop: 0 }}>Unirse a una partida</h2>
          <input
            type="text"
            placeholder="Código de la partida"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)}
            style={{ width: "100%", padding: "6px 8px", marginBottom: "0.75rem", textTransform: "uppercase" }}
          />
          {decks.length === 0 ? (
            <p className="state-message">No tienes mazos todavía.</p>
          ) : (
            <>
              <select
                value={joinDeckId}
                onChange={(e) => setJoinDeckId(e.target.value)}
                style={{ width: "100%", padding: "6px 8px", marginBottom: "0.75rem" }}
              >
                <option value="">Elige un mazo…</option>
                {decks.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.format === "commander" ? "Commander" : "Standard"})
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn"
                disabled={!joinCode.trim() || !joinDeckId || joinMutation.isPending}
                onClick={() => joinMutation.mutate()}
              >
                {joinMutation.isPending ? "Uniéndote…" : "Unirse"}
              </button>
              {joinMutation.isError && (
                <p className="state-message state-message--error">
                  {joinMutation.error instanceof ApiError ? joinMutation.error.message : "No se pudo unir a la partida."}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
