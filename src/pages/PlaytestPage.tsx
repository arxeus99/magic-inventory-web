import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CardThumb } from "../components/CardThumb";
import { ErrorState, LoadingState } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import type { CardDTO, DeckDetailDTO } from "../lib/api";
import { apiClient } from "../lib/apiClient";
import { primaryTypeLabel, TYPE_GROUP_ORDER } from "../lib/cardType";
import { isFreeToPlay, landProducedColors, parseManaCost, selectLandsForCost } from "../lib/mana";
import type { CardInstance, PlaytestAction, PlaytestDeckInput, PlaytestState, ZoneName } from "../lib/playtest";
import { createInitialState, playtestReducer } from "../lib/playtest";

const BATTLEFIELD_GROUP_ORDER = [...TYPE_GROUP_ORDER.filter((label) => label !== "Tierras"), "Tierras"];

// Reverso oficial de Magic servido por Scryfall — mismo dominio que el resto de imágenes de carta de la app.
const CARD_BACK_URL = "https://cards.scryfall.io/back.png";

function buildDeckInput(deck: DeckDetailDTO): PlaytestDeckInput {
  return {
    entries: deck.entries,
    commanderCard: deck.commander?.card ?? null,
    startingLife: deck.deck.format === "commander" ? 40 : 20,
  };
}

function groupBattlefield(instances: CardInstance[]) {
  const byLabel = new Map<string, CardInstance[]>();
  for (const instance of instances) {
    const label = primaryTypeLabel(instance.card.typeLine);
    if (!byLabel.has(label)) byLabel.set(label, []);
    byLabel.get(label)!.push(instance);
  }
  return BATTLEFIELD_GROUP_ORDER.filter((label) => byLabel.has(label)).map((label) => ({
    label,
    items: byLabel.get(label)!,
  }));
}

function CounterRow({
  label,
  value,
  onAdjust,
}: {
  label: string;
  value: number;
  onAdjust: (delta: number) => void;
}) {
  return (
    <div className="playtest-counter-row">
      <button type="button" className="playtest-counter-btn" onClick={() => onAdjust(-1)} disabled={value === 0}>
        −
      </button>
      <span className={`playtest-counter-value${value > 0 ? " playtest-counter-value--active" : ""}`}>
        {label} {value}
      </span>
      <button type="button" className="playtest-counter-btn" onClick={() => onAdjust(1)}>
        +
      </button>
    </div>
  );
}

function CardTile({
  instance,
  actions,
  onClickThumb,
  onAdjustCounter,
}: {
  instance: CardInstance;
  actions: { label: string; onClick: () => void }[];
  onClickThumb?: () => void;
  onAdjustCounter?: (kind: "plusOne" | "generic", delta: number) => void;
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
      {onAdjustCounter && (
        <>
          <CounterRow
            label="+1/+1"
            value={instance.plusOneCounters}
            onAdjust={(delta) => onAdjustCounter("plusOne", delta)}
          />
          <CounterRow
            label="Ctr"
            value={instance.genericCounters}
            onAdjust={(delta) => onAdjustCounter("generic", delta)}
          />
        </>
      )}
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

function LibraryPile({
  count,
  onDraw,
  onView,
  lookCount,
  onLookCountChange,
  onLook,
}: {
  count: number;
  onDraw: () => void;
  onView: () => void;
  lookCount: number;
  onLookCountChange: (n: number) => void;
  onLook: () => void;
}) {
  if (count === 0) {
    return (
      <div className="playtest-pile">
        <span className="playtest-pile__label">Mazo</span>
        <span className="playtest-card-back playtest-card-back--empty" />
      </div>
    );
  }
  return (
    <div className="playtest-pile">
      <span className="playtest-pile__label">Mazo</span>
      <span className="playtest-card-back" onClick={onDraw} title="Robar 1">
        <img src={CARD_BACK_URL} alt="Reverso del mazo" className="playtest-card-back__img" />
        <span className="playtest-card-back__count">{count}</span>
      </span>
      <div className="playtest-card__actions">
        <button type="button" className="edition-link" onClick={onDraw}>
          Robar 1
        </button>
        <button type="button" className="edition-link" onClick={onView}>
          Ver mazo
        </button>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <input
          type="number"
          min={1}
          max={count}
          value={lookCount}
          onChange={(e) => onLookCountChange(Number(e.target.value))}
          style={{ width: 44, padding: "2px 4px", textAlign: "center" }}
        />
        <button type="button" className="edition-link" onClick={onLook}>
          Mirar
        </button>
      </div>
    </div>
  );
}

function EmptyPile({ label }: { label: string }) {
  return (
    <div className="playtest-pile">
      <span className="playtest-pile__label">{label}</span>
      <span className="playtest-card-back playtest-card-back--empty" />
    </div>
  );
}

function FaceUpPile({
  label,
  topCard,
  count,
  onView,
}: {
  label: string;
  topCard: CardDTO;
  count: number;
  onView: () => void;
}) {
  return (
    <div className="playtest-pile">
      <span className="playtest-pile__label">
        {label} · {count}
      </span>
      <span className="playtest-card-back-wrap" onClick={onView}>
        <CardThumb src={topCard.images.small} alt={topCard.name} className="card-thumb card-thumb--playtest" />
      </span>
      <div className="playtest-card__actions">
        <button type="button" className="edition-link" onClick={onView}>
          Ver {label.toLowerCase()}
        </button>
      </div>
    </div>
  );
}

export function PlaytestPage() {
  const { id } = useParams<{ id: string }>();
  const deckId = id!;
  const deckQuery = useQuery({ queryKey: ["deck", deckId], queryFn: () => apiClient.getDeck(deckId) });
  const tokensQuery = useQuery({ queryKey: ["deck-tokens", deckId], queryFn: () => apiClient.getDeckTokens(deckId) });

  const [state, setState] = useState<PlaytestState | null>(null);
  const [viewingLibrary, setViewingLibrary] = useState(false);
  const [viewingZone, setViewingZone] = useState<"graveyard" | "exile" | null>(null);
  const [pickingToken, setPickingToken] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [lookCount, setLookCount] = useState(3);
  const [peeking, setPeeking] = useState<CardInstance[] | null>(null);
  const [lookDecisions, setLookDecisions] = useState<Record<string, "top" | "bottom" | "graveyard">>({});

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

  /**
   * Comprueba si hay tierras sin tocar suficientes para pagar el coste de la carta y,
   * si las hay, las tapa automáticamente al jugarla. Es una aproximación (no entiende
   * costes reducidos, X, ni tierras raras que no digan "Add" claramente en su texto),
   * así que si no encuentra maná suficiente deja elegir si jugarla igualmente.
   */
  function handlePlay(instance: CardInstance, from: ZoneName) {
    const cost = parseManaCost(instance.card.manaCost);
    if (isFreeToPlay(cost)) {
      move(instance.instanceId, from, "battlefield");
      return;
    }
    const untappedLands = state!.zones.battlefield.filter(
      (c) => !c.tapped && (c.card.typeLine ?? "").includes("Land"),
    );
    const landInfo = untappedLands.map((l) => ({ instanceId: l.instanceId, colors: landProducedColors(l.card) }));
    const tapPlan = selectLandsForCost(cost, landInfo);
    if (!tapPlan) {
      const proceed = confirm(
        `No detecto maná suficiente para ${instance.card.name} (coste ${instance.card.manaCost ?? "?"}). ¿Jugarla igualmente sin tapar tierras?`,
      );
      if (!proceed) return;
      move(instance.instanceId, from, "battlefield");
      return;
    }
    dispatch({ type: "playWithMana", instanceId: instance.instanceId, from, tapInstanceIds: tapPlan });
  }

  const zoneModalInstances = viewingZone ? state.zones[viewingZone] : [];
  const battlefieldGroups = groupBattlefield(state.zones.battlefield);
  const graveyardTop = state.zones.graveyard[state.zones.graveyard.length - 1];
  const exileTop = state.zones.exile[state.zones.exile.length - 1];
  const commander = state.zones.command[0];
  const isCommanderDeck = deckQuery.data.deck.format === "commander";

  return (
    <div className={fullscreen ? "playtest-fullscreen" : undefined}>
      {!fullscreen && (
        <p>
          <Link to={`/decks/${deckId}`}>← Volver al mazo</Link>
        </p>
      )}

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <h1 style={{ margin: 0, fontSize: fullscreen ? "1.1rem" : undefined }}>
          Playtest: {deckQuery.data.deck.name}
        </h1>
        <div style={{ display: "flex", gap: 8 }}>
          {tokensQuery.data && tokensQuery.data.tokens.length > 0 && (
            <button type="button" className="btn btn-secondary" onClick={() => setPickingToken(true)}>
              Crear token
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={() => setFullscreen((v) => !v)}>
            {fullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
          </button>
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
          Pasar turno (enderezar y robar)
        </button>
      </div>

      <div className="card-surface" style={{ padding: "0.75rem", marginBottom: "1rem" }}>
        <h2 style={{ fontSize: "0.85rem", margin: "0 0 8px" }}>Campo de batalla · {state.zones.battlefield.length}</h2>
        {state.zones.battlefield.length === 0 ? (
          <p className="state-message" style={{ margin: 0 }}>
            Todavía no has jugado ninguna carta.
          </p>
        ) : (
          battlefieldGroups.map((group) => (
            <div key={group.label} className="playtest-subzone">
              <div className="playtest-subzone__label">
                {group.label} · {group.items.length}
              </div>
              <div className="playtest-row">
                {group.items.map((instance) => (
                  <CardTile
                    key={instance.instanceId}
                    instance={instance}
                    onClickThumb={() => dispatch({ type: "toggleTap", instanceId: instance.instanceId })}
                    onAdjustCounter={(kind, delta) =>
                      dispatch({ type: "adjustCounter", instanceId: instance.instanceId, kind, delta })
                    }
                    actions={[
                      { label: "Mano", onClick: () => move(instance.instanceId, "battlefield", "hand") },
                      { label: "Cementerio", onClick: () => move(instance.instanceId, "battlefield", "graveyard") },
                      { label: "Exilio", onClick: () => move(instance.instanceId, "battlefield", "exile") },
                    ]}
                  />
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      <div className="playtest-hand-and-piles">
        <div className="card-surface playtest-hand-panel">
          <h2 style={{ fontSize: "0.85rem", margin: "0 0 8px" }}>Mano · {state.zones.hand.length}</h2>
          {state.zones.hand.length === 0 ? (
            <p className="state-message" style={{ margin: 0 }}>
              No tienes cartas en la mano.
            </p>
          ) : (
            <div className="playtest-row playtest-hand-row">
              {state.zones.hand.map((instance) => (
                <CardTile
                  key={instance.instanceId}
                  instance={instance}
                  actions={[
                    { label: "Jugar", onClick: () => handlePlay(instance, "hand") },
                    { label: "Descartar", onClick: () => move(instance.instanceId, "hand", "graveyard") },
                    { label: "Exiliar", onClick: () => move(instance.instanceId, "hand", "exile") },
                  ]}
                />
              ))}
            </div>
          )}
        </div>

        <div className="playtest-piles-row">
          <LibraryPile
            count={state.zones.library.length}
            onDraw={() => dispatch({ type: "draw" })}
            onView={() => setViewingLibrary(true)}
            lookCount={lookCount}
            onLookCountChange={setLookCount}
            onLook={() => {
              const n = Math.max(1, Math.min(lookCount, state.zones.library.length));
              setPeeking(state.zones.library.slice(0, n));
              setLookDecisions({});
            }}
          />

          {isCommanderDeck &&
            (commander ? (
              <div className="playtest-pile">
                <span className="playtest-pile__label">Mando</span>
                <CardTile
                  instance={commander}
                  actions={[{ label: "Lanzar", onClick: () => handlePlay(commander, "command") }]}
                />
              </div>
            ) : (
              <EmptyPile label="Mando" />
            ))}

          {graveyardTop ? (
            <FaceUpPile
              label="Cementerio"
              topCard={graveyardTop.card}
              count={state.zones.graveyard.length}
              onView={() => setViewingZone("graveyard")}
            />
          ) : (
            <EmptyPile label="Cementerio" />
          )}

          {exileTop ? (
            <FaceUpPile
              label="Exilio"
              topCard={exileTop.card}
              count={state.zones.exile.length}
              onView={() => setViewingZone("exile")}
            />
          ) : (
            <EmptyPile label="Exilio" />
          )}
        </div>
      </div>

      {pickingToken && (
        <Modal title="Crear token" onClose={() => setPickingToken(false)}>
          <div className="playtest-row">
            {(tokensQuery.data?.tokens ?? []).map((token) => (
              <div key={token.id} className="playtest-card">
                <CardThumb
                  src={token.images.small}
                  previewSrc={token.images.normal}
                  alt={token.name}
                  className="card-thumb card-thumb--playtest"
                />
                <div className="playtest-card__actions">
                  <button
                    type="button"
                    className="edition-link"
                    onClick={() => {
                      dispatch({ type: "createToken", card: token });
                      setPickingToken(false);
                    }}
                  >
                    Crear
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Modal>
      )}

      {peeking && (
        <Modal title={`Mirar ${peeking.length} carta(s) arriba del mazo`} onClose={() => setPeeking(null)} wide>
          <div className="playtest-row">
            {peeking.map((instance) => {
              const decision = lookDecisions[instance.instanceId] ?? "top";
              function setDecision(value: "top" | "bottom" | "graveyard") {
                setLookDecisions((prev) => ({ ...prev, [instance.instanceId]: value }));
              }
              return (
                <div key={instance.instanceId} className="playtest-card">
                  <CardThumb
                    src={instance.card.images.small}
                    previewSrc={instance.card.images.normal}
                    alt={instance.card.name}
                    className="card-thumb card-thumb--playtest"
                  />
                  <div className="playtest-card__actions">
                    <button
                      type="button"
                      className={`edition-link${decision === "top" ? " active" : ""}`}
                      onClick={() => setDecision("top")}
                    >
                      Arriba
                    </button>
                    <button
                      type="button"
                      className={`edition-link${decision === "bottom" ? " active" : ""}`}
                      onClick={() => setDecision("bottom")}
                    >
                      Al fondo
                    </button>
                    <button
                      type="button"
                      className={`edition-link${decision === "graveyard" ? " active" : ""}`}
                      onClick={() => setDecision("graveyard")}
                    >
                      Cementerio
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <div style={{ marginTop: "1rem", display: "flex", justifyContent: "flex-end" }}>
            <button
              type="button"
              className="btn"
              onClick={() => {
                dispatch({
                  type: "resolveLookAtTop",
                  peekedIds: peeking.map((c) => c.instanceId),
                  decisions: lookDecisions,
                });
                setPeeking(null);
              }}
            >
              Confirmar
            </button>
          </div>
        </Modal>
      )}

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
