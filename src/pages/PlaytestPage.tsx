import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CardThumb } from "../components/CardThumb";
import { ErrorState, LoadingState } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import type { DeckDetailDTO } from "../lib/api";
import { apiClient } from "../lib/apiClient";
import type { CardInstance, PlaytestAction, PlaytestDeckInput, PlaytestState, ZoneName } from "../lib/playtest";
import { createInitialState, playtestReducer } from "../lib/playtest";

function buildDeckInput(deck: DeckDetailDTO): PlaytestDeckInput {
  return {
    entries: deck.entries,
    commanderCard: deck.commander?.card ?? null,
    startingLife: deck.deck.format === "commander" ? 40 : 20,
  };
}

function CardTile({
  instance,
  actions,
  onClickThumb,
}: {
  instance: CardInstance;
  actions: { label: string; onClick: () => void }[];
  onClickThumb?: () => void;
}) {
  return (
    <div className="playtest-card">
      <span
        className={`playtest-card__thumb-wrap${instance.tapped ? " playtest-card__thumb-wrap--tapped" : ""}`}
        onClick={onClickThumb}
      >
        <CardThumb
          src={instance.card.images.small}
          previewSrc={instance.card.images.normal}
          alt={instance.card.name}
          className="card-thumb card-thumb--playtest"
        />
      </span>
      <div className="playtest-card__actions">
        {actions.map((action) => (
          <button key={action.label} type="button" className="edition-link" onClick={action.onClick}>
            {action.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function ZoneSection({
  title,
  instances,
  emptyLabel,
  renderActions,
  onTapCard,
}: {
  title: string;
  instances: CardInstance[];
  emptyLabel: string;
  renderActions: (instance: CardInstance) => { label: string; onClick: () => void }[];
  onTapCard?: (instanceId: string) => void;
}) {
  return (
    <div className="card-surface" style={{ padding: "0.75rem", marginBottom: "1rem" }}>
      <h2 style={{ fontSize: "0.85rem", margin: "0 0 8px" }}>
        {title} · {instances.length}
      </h2>
      {instances.length === 0 ? (
        <p className="state-message" style={{ margin: 0 }}>
          {emptyLabel}
        </p>
      ) : (
        <div className="playtest-row">
          {instances.map((instance) => (
            <CardTile
              key={instance.instanceId}
              instance={instance}
              actions={renderActions(instance)}
              onClickThumb={onTapCard ? () => onTapCard(instance.instanceId) : undefined}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function PlaytestPage() {
  const { id } = useParams<{ id: string }>();
  const deckId = id!;
  const deckQuery = useQuery({ queryKey: ["deck", deckId], queryFn: () => apiClient.getDeck(deckId) });

  const [state, setState] = useState<PlaytestState | null>(null);
  const [viewingLibrary, setViewingLibrary] = useState(false);
  const [viewingZone, setViewingZone] = useState<"graveyard" | "exile" | null>(null);

  useEffect(() => {
    if (deckQuery.data && !state) {
      setState(createInitialState(buildDeckInput(deckQuery.data)));
    }
  }, [deckQuery.data, state]);

  function dispatch(action: PlaytestAction) {
    setState((prev) => (prev ? playtestReducer(prev, action) : prev));
  }

  if (deckQuery.isLoading) return <LoadingState label="Cargando mazo…" />;
  if (deckQuery.isError || !deckQuery.data) return <ErrorState message="No se pudo cargar el mazo." />;
  if (!state) return <LoadingState label="Barajando…" />;

  function move(instanceId: string, from: ZoneName, to: ZoneName, toTop = false) {
    dispatch({ type: "move", instanceId, from, to, toTop });
  }

  const zoneModalInstances = viewingZone ? state.zones[viewingZone] : [];

  return (
    <div>
      <p>
        <Link to={`/decks/${deckId}`}>← Volver al mazo</Link>
      </p>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <h1 style={{ margin: 0 }}>Playtest: {deckQuery.data.deck.name}</h1>
        <button
          type="button"
          className="btn btn-danger"
          onClick={() => {
            if (confirm("¿Empezar una partida nueva? Se perderá la partida actual.")) {
              setState(createInitialState(buildDeckInput(deckQuery.data!)));
            }
          }}
        >
          Nueva partida
        </button>
      </div>

      <div className="card-surface" style={{ padding: "0.75rem", margin: "1rem 0", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "1.25rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span className="card-meta">Vida</span>
          <button type="button" className="btn btn-secondary" onClick={() => dispatch({ type: "lifeDelta", amount: -1 })}>
            −
          </button>
          <strong style={{ fontSize: "1.2rem", minWidth: 28, textAlign: "center" }}>{state.life}</strong>
          <button type="button" className="btn btn-secondary" onClick={() => dispatch({ type: "lifeDelta", amount: 1 })}>
            +
          </button>
        </div>

        <span className="card-meta">Turno {state.turn}</span>
        {state.mulligans > 0 && <span className="card-meta">Mulligans: {state.mulligans}</span>}

        <button type="button" className="btn" onClick={() => dispatch({ type: "draw" })}>
          Robar carta
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => dispatch({ type: "mulligan" })}>
          Mulligan
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => dispatch({ type: "shuffleLibrary" })}>
          Mezclar mazo
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => dispatch({ type: "nextTurn" })}>
          Pasar turno (enderezar todo)
        </button>
      </div>

      {state.zones.command.length > 0 && (
        <ZoneSection
          title="Zona de mando"
          instances={state.zones.command}
          emptyLabel=""
          renderActions={(instance) => [
            { label: "Lanzar", onClick: () => move(instance.instanceId, "command", "battlefield") },
          ]}
        />
      )}

      <ZoneSection
        title="Campo de batalla"
        instances={state.zones.battlefield}
        emptyLabel="Todavía no has jugado ninguna carta."
        onTapCard={(instanceId) => dispatch({ type: "toggleTap", instanceId })}
        renderActions={(instance) => [
          { label: "Mano", onClick: () => move(instance.instanceId, "battlefield", "hand") },
          { label: "Cementerio", onClick: () => move(instance.instanceId, "battlefield", "graveyard") },
          { label: "Exilio", onClick: () => move(instance.instanceId, "battlefield", "exile") },
        ]}
      />

      <ZoneSection
        title="Mano"
        instances={state.zones.hand}
        emptyLabel="No tienes cartas en la mano."
        renderActions={(instance) => [
          { label: "Jugar", onClick: () => move(instance.instanceId, "hand", "battlefield") },
          { label: "Descartar", onClick: () => move(instance.instanceId, "hand", "graveyard") },
          { label: "Exiliar", onClick: () => move(instance.instanceId, "hand", "exile") },
        ]}
      />

      <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
        <div className="card-surface" style={{ padding: "0.75rem", flex: "1 1 160px" }}>
          <h2 style={{ fontSize: "0.85rem", margin: "0 0 8px" }}>Mazo · {state.zones.library.length}</h2>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-secondary" onClick={() => dispatch({ type: "draw" })}>
              Robar 1
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={state.zones.library.length === 0}
              onClick={() => setViewingLibrary(true)}
            >
              Ver mazo restante
            </button>
          </div>
        </div>

        <div className="card-surface" style={{ padding: "0.75rem", flex: "1 1 160px" }}>
          <h2 style={{ fontSize: "0.85rem", margin: "0 0 8px" }}>Cementerio · {state.zones.graveyard.length}</h2>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={state.zones.graveyard.length === 0}
            onClick={() => setViewingZone("graveyard")}
          >
            Ver cementerio
          </button>
        </div>

        <div className="card-surface" style={{ padding: "0.75rem", flex: "1 1 160px" }}>
          <h2 style={{ fontSize: "0.85rem", margin: "0 0 8px" }}>Exilio · {state.zones.exile.length}</h2>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={state.zones.exile.length === 0}
            onClick={() => setViewingZone("exile")}
          >
            Ver exilio
          </button>
        </div>
      </div>

      {viewingLibrary && (
        <Modal title="Mazo restante (de arriba a abajo)" onClose={() => setViewingLibrary(false)} wide>
          <div className="playtest-row">
            {state.zones.library.map((instance) => (
              <CardTile
                key={instance.instanceId}
                instance={instance}
                actions={[{ label: "A la mano", onClick: () => move(instance.instanceId, "library", "hand") }]}
              />
            ))}
          </div>
        </Modal>
      )}

      {viewingZone && (
        <Modal
          title={viewingZone === "graveyard" ? "Cementerio" : "Exilio"}
          onClose={() => setViewingZone(null)}
          wide
        >
          <div className="playtest-row">
            {zoneModalInstances.map((instance) => (
              <CardTile
                key={instance.instanceId}
                instance={instance}
                actions={[
                  { label: "Mano", onClick: () => move(instance.instanceId, viewingZone, "hand") },
                  { label: "Campo", onClick: () => move(instance.instanceId, viewingZone, "battlefield") },
                  { label: "Mazo (arriba)", onClick: () => move(instance.instanceId, viewingZone, "library", true) },
                ]}
              />
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
