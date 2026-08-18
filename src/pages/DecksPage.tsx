import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ErrorState, LoadingState } from "../components/LoadingState";
import type { DeckFormat } from "../lib/api";
import { apiClient } from "../lib/apiClient";

export function DecksPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [format, setFormat] = useState<DeckFormat>("commander");

  const decksQuery = useQuery({ queryKey: ["decks"], queryFn: () => apiClient.listDecks() });

  const createMutation = useMutation({
    mutationFn: () => apiClient.createDeck({ name: name.trim(), format }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["decks"] });
      navigate(`/decks/${result.deck.id}`);
    },
  });

  return (
    <div>
      <h1>Mazos</h1>

      <form
        className="identify-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          createMutation.mutate();
        }}
      >
        <input placeholder="Nombre del mazo" value={name} onChange={(e) => setName(e.target.value)} />
        <select value={format} onChange={(e) => setFormat(e.target.value as DeckFormat)}>
          <option value="commander">Commander</option>
          <option value="standard">Standard</option>
        </select>
        <button className="btn" type="submit" disabled={createMutation.isPending}>
          {createMutation.isPending ? "Creando…" : "Crear mazo"}
        </button>
      </form>

      {createMutation.isError && <ErrorState message="No se pudo crear el mazo." />}

      {decksQuery.isLoading && <LoadingState label="Cargando mazos…" />}
      {decksQuery.isError && <ErrorState message="No se pudieron cargar los mazos." />}

      {decksQuery.data && decksQuery.data.decks.length === 0 && (
        <p className="state-message">Todavía no tienes ningún mazo.</p>
      )}

      {decksQuery.data && decksQuery.data.decks.length > 0 && (
        <div className="candidate-list">
          {decksQuery.data.decks.map((deck) => (
            <Link
              key={deck.id}
              to={`/decks/${deck.id}`}
              className="candidate-card"
              style={{ textDecoration: "none" }}
            >
              <div>
                <div className="card-name">{deck.name}</div>
                <div className="card-meta">
                  {deck.format === "commander" ? "Commander" : "Standard"} · {deck.cardCount} cartas
                  {deck.format === "commander" && !deck.hasCommander ? " · sin comandante" : ""}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
