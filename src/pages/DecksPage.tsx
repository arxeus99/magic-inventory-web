import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CardGridItem } from "../components/CardGridItem";
import { CardIdentifySearch } from "../components/CardIdentifySearch";
import { CardThumb } from "../components/CardThumb";
import { ColorPips } from "../components/ColorPips";
import { Modal } from "../components/Modal";
import { PreconDeckImportPanel } from "../components/PreconDeckImportPanel";
import { ErrorState, LoadingState } from "../components/LoadingState";
import { ViewModeToggle } from "../components/ViewModeToggle";
import type { CardDTO, DeckFormat } from "../lib/api";
import { apiClient } from "../lib/apiClient";
import { useViewMode } from "../lib/useViewMode";

type Mode = "empty" | "precon";

export function DecksPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<Mode>("empty");
  const [name, setName] = useState("");
  const [format, setFormat] = useState<DeckFormat>("commander");
  const [coverCard, setCoverCard] = useState<CardDTO | null>(null);
  const [pickingCover, setPickingCover] = useState(false);
  const { mode: viewMode, setMode: setViewMode } = useViewMode("decks");

  const decksQuery = useQuery({ queryKey: ["decks"], queryFn: () => apiClient.listDecks() });

  const createMutation = useMutation({
    mutationFn: () =>
      apiClient.createDeck({ name: name.trim(), format, coverCardId: coverCard?.id }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["decks"] });
      navigate(`/decks/${result.deck.id}`);
    },
  });

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <h1>Mazos</h1>
        <ViewModeToggle mode={viewMode} onChange={setViewMode} />
      </div>

      <div className="input-mode-tabs">
        <button type="button" className={mode === "empty" ? "active" : ""} onClick={() => setMode("empty")}>
          Crear vacío
        </button>
        <button type="button" className={mode === "precon" ? "active" : ""} onClick={() => setMode("precon")}>
          Importar precon de Commander
        </button>
      </div>

      {mode === "empty" && (
        <>
          <form
            className="identify-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              createMutation.mutate();
            }}
          >
            <input placeholder="Nombre del mazo" value={name} onChange={(e) => setName(e.target.value)} />
            <select
              value={format}
              onChange={(e) => {
                setFormat(e.target.value as DeckFormat);
                setCoverCard(null);
              }}
            >
              <option value="commander">Commander</option>
              <option value="standard">Standard</option>
            </select>
            <button className="btn" type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? "Creando…" : "Crear mazo"}
            </button>
          </form>

          {format !== "commander" && (
            <div style={{ marginTop: "0.75rem" }}>
              {coverCard ? (
                <div className="candidate-card" style={{ border: "none", cursor: "default", padding: 0 }}>
                  <CardThumb
                    src={coverCard.images.small}
                    previewSrc={coverCard.images.normal}
                    alt={coverCard.name}
                  />
                  <div>
                    <div className="card-name">{coverCard.name}</div>
                    <div className="card-meta">Portada elegida</div>
                  </div>
                  <button
                    type="button"
                    className="edition-link"
                    style={{ marginLeft: "auto" }}
                    onClick={() => setCoverCard(null)}
                  >
                    Quitar
                  </button>
                </div>
              ) : (
                <button type="button" className="edition-link" onClick={() => setPickingCover(true)}>
                  + Elegir carta de portada (opcional)
                </button>
              )}
            </div>
          )}

          {createMutation.isError && <ErrorState message="No se pudo crear el mazo." />}
        </>
      )}

      {pickingCover && (
        <Modal title="Elegir carta de portada" onClose={() => setPickingCover(false)}>
          <CardIdentifySearch
            onSelect={(card) => {
              setCoverCard(card);
              setPickingCover(false);
            }}
          />
        </Modal>
      )}

      {mode === "precon" && (
        <div style={{ marginBottom: "1.5rem" }}>
          <p className="card-meta">
            Busca por nombre un mazo preconstruido oficial de Commander (p.ej. "Necron Dynasties") y se importa
            completo, con comandante y todas las cartas exactas.
          </p>
          <PreconDeckImportPanel />
        </div>
      )}

      {decksQuery.isLoading && <LoadingState label="Cargando mazos…" />}
      {decksQuery.isError && <ErrorState message="No se pudieron cargar los mazos." />}

      {decksQuery.data && decksQuery.data.decks.length === 0 && (
        <p className="state-message">Todavía no tienes ningún mazo.</p>
      )}

      {decksQuery.data && decksQuery.data.decks.length > 0 && viewMode === "list" && (
        <div className="candidate-list">
          {decksQuery.data.decks.map((deck) => {
            const coverImage = deck.commanderCard ?? deck.coverCard;
            return (
              <Link
                key={deck.id}
                to={`/decks/${deck.id}`}
                className="candidate-card"
                style={{ textDecoration: "none" }}
              >
                {coverImage && (
                  <CardThumb src={coverImage.images.small} previewSrc={coverImage.images.normal} alt={deck.name} />
                )}
                <div>
                  <div className="card-name">{deck.name}</div>
                  <div className="card-meta" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    {deck.format === "commander" ? "Commander" : "Standard"} · {deck.cardCount} cartas
                    {deck.format === "commander" && !deck.hasCommander ? " · sin comandante" : ""}
                    {deck.commanderCard && <ColorPips colors={deck.commanderCard.colorIdentity} />}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {decksQuery.data && decksQuery.data.decks.length > 0 && viewMode === "grid" && (
        <div className="card-grid">
          {decksQuery.data.decks.map((deck) => {
            const coverImage = deck.commanderCard ?? deck.coverCard;
            return (
              <CardGridItem
                key={deck.id}
                to={`/decks/${deck.id}`}
                image={coverImage?.images.small}
                previewImage={coverImage?.images.normal}
                name={deck.name}
                colors={deck.commanderCard?.colorIdentity ?? []}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
