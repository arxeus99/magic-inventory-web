import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import type { ImportPreconDeckResultDTO, PreconDeckDetailDTO, PreconDeckSummaryDTO } from "../lib/api";
import { apiClient } from "../lib/apiClient";
import { ErrorState, LoadingState } from "./LoadingState";

type Step = "search" | "preview" | "resolving-missing";

export function PreconDeckImportPanel() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [step, setStep] = useState<Step>("search");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PreconDeckSummaryDTO[]>([]);
  const [searched, setSearched] = useState(false);
  const [selected, setSelected] = useState<PreconDeckDetailDTO | null>(null);
  const [deckNameOverride, setDeckNameOverride] = useState("");
  const [importResult, setImportResult] = useState<ImportPreconDeckResultDTO | null>(null);
  const [bulkProgress, setBulkProgress] = useState<string | null>(null);

  const searchMutation = useMutation({
    mutationFn: (q: string) => apiClient.searchPreconDecks(q),
    onSuccess: (data) => {
      setResults(data.decks);
      setSearched(true);
    },
  });

  const previewMutation = useMutation({
    mutationFn: (id: string) => apiClient.getPreconDeck(id),
    onSuccess: (data) => {
      setSelected(data);
      setDeckNameOverride(data.name);
      setStep("preview");
    },
  });

  const importMutation = useMutation({
    mutationFn: () => apiClient.importPreconDeck(selected!.id, { deckName: deckNameOverride.trim() || undefined }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["decks"] });
      setImportResult(result);
      setStep("resolving-missing");
    },
  });

  async function bulkResolve(target: "collection" | "wishlist") {
    if (!importResult) return;
    const toResolve = importResult.missingFromCollection.filter((c) => c.neededQuantity - c.ownedQuantity > 0);
    setBulkProgress(`Añadiendo ${toResolve.length} cartas…`);
    for (const [i, card] of toResolve.entries()) {
      const quantity = card.neededQuantity - card.ownedQuantity;
      if (target === "collection") {
        await apiClient.addInventoryItem({ cardId: card.cardId, quantity });
      } else {
        await apiClient.addWishlistItem({ cardId: card.cardId, quantity });
      }
      setBulkProgress(`Añadiendo cartas… (${i + 1}/${toResolve.length})`);
    }
    queryClient.invalidateQueries({ queryKey: ["inventory"] });
    queryClient.invalidateQueries({ queryKey: ["inventory-value"] });
    queryClient.invalidateQueries({ queryKey: ["wishlist"] });
    setBulkProgress(null);
    navigate(`/decks/${importResult.deckId}`);
  }

  if (step === "resolving-missing" && importResult) {
    const missing = importResult.missingFromCollection.filter((c) => c.neededQuantity - c.ownedQuantity > 0);
    return (
      <div className="card-surface" style={{ padding: "1rem" }}>
        <h2 style={{ fontSize: "1rem", marginTop: 0 }}>Mazo importado</h2>
        {missing.length === 0 ? (
          <>
            <p className="card-meta">Ya tenías todas las cartas de este mazo en tu colección.</p>
            <button className="btn" type="button" onClick={() => navigate(`/decks/${importResult.deckId}`)}>
              Ir al mazo
            </button>
          </>
        ) : bulkProgress ? (
          <LoadingState label={bulkProgress} />
        ) : (
          <>
            <p className="card-meta">
              Te faltan <strong>{missing.length}</strong> cartas de este mazo en tu colección. ¿Qué quieres
              hacer con ellas?
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12, maxWidth: 360 }}>
              <button className="btn" type="button" onClick={() => bulkResolve("collection")}>
                Añadir las {missing.length} a mi colección
              </button>
              <button className="btn btn-secondary" type="button" onClick={() => bulkResolve("wishlist")}>
                Añadir las {missing.length} a la lista de buscados
              </button>
              <button
                className="edition-link"
                type="button"
                style={{ marginTop: 4 }}
                onClick={() => navigate(`/decks/${importResult.deckId}`)}
              >
                Ir al mazo sin hacer nada más
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  if (step === "preview" && selected) {
    return (
      <div className="card-surface" style={{ padding: "1rem" }}>
        <button type="button" className="edition-link" onClick={() => setStep("search")}>
          ← Volver a la búsqueda
        </button>
        <h2 style={{ marginTop: 8, marginBottom: 4 }}>{selected.name}</h2>
        <p className="card-meta">
          {selected.setCode.toUpperCase()}
          {selected.releaseDate ? ` · ${new Date(selected.releaseDate).getFullYear()}` : ""} ·{" "}
          {selected.cards.reduce((n, c) => n + c.quantity, 0) + (selected.commander ? 1 : 0)} cartas
        </p>

        {selected.commander && (
          <p>
            <strong>Comandante:</strong> {selected.commander.name}
          </p>
        )}

        <div
          className="card-surface"
          style={{ maxHeight: 220, overflowY: "auto", padding: "0.6rem 0.9rem", margin: "0.75rem 0" }}
        >
          {selected.cards.map((c, i) => (
            <div key={`${c.scryfallId}-${i}`} className="card-meta">
              {c.quantity}× {c.name}
            </div>
          ))}
        </div>

        <div className="field" style={{ maxWidth: 320, marginBottom: 12 }}>
          <label htmlFor="deckNameOverride">Nombre del mazo</label>
          <input id="deckNameOverride" value={deckNameOverride} onChange={(e) => setDeckNameOverride(e.target.value)} />
        </div>

        <button className="btn" type="button" disabled={importMutation.isPending} onClick={() => importMutation.mutate()}>
          {importMutation.isPending ? "Importando… (puede tardar hasta un minuto)" : "Importar mazo completo"}
        </button>
        {importMutation.isError && <ErrorState message="No se pudo importar el mazo." />}
      </div>
    );
  }

  return (
    <div>
      <form
        className="identify-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!query.trim()) return;
          searchMutation.mutate(query.trim());
        }}
      >
        <input
          placeholder="p.ej. Necron Dynasties"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button className="btn" type="submit" disabled={searchMutation.isPending}>
          {searchMutation.isPending ? "Buscando…" : "Buscar"}
        </button>
      </form>

      {searchMutation.isError && <ErrorState message="No se pudo buscar mazos preconstruidos." />}
      {searched && results.length === 0 && !searchMutation.isPending && (
        <p className="state-message">No encontramos ningún precon de Commander parecido a "{query}".</p>
      )}

      {results.length > 0 && (
        <div className="candidate-list">
          {results.map((deck) => (
            <button
              key={deck.id}
              type="button"
              className="candidate-card"
              disabled={previewMutation.isPending}
              onClick={() => previewMutation.mutate(deck.id)}
            >
              <div>
                <div className="card-name">{deck.name}</div>
                <div className="card-meta">
                  {deck.setCode.toUpperCase()}
                  {deck.releaseDate ? ` · ${new Date(deck.releaseDate).getFullYear()}` : ""}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
