import { useQuery } from "@tanstack/react-query";
import type { CSSProperties, DragEvent, MouseEvent, ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CardThumb } from "../components/CardThumb";
import { ErrorState, LoadingState } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import type { CardDTO, DeckDetailDTO } from "../lib/api";
import { apiClient } from "../lib/apiClient";
// Comprobación de maná desactivada a petición del usuario (ver handlePlay más abajo) — se deja sin usar, no se borra.
// import { isFreeToPlay, landProducedColors, parseManaCost, selectLandsForCost } from "../lib/mana";
import type { CardInstance, PlaytestAction, PlaytestDeckInput, PlaytestState, ZoneName } from "../lib/playtest";
import { createInitialState, playtestReducer } from "../lib/playtest";

// Reverso oficial de Magic servido por Scryfall — mismo dominio que el resto de imágenes de carta de la app.
const CARD_BACK_URL = "https://cards.scryfall.io/back.png";

function buildDeckInput(deck: DeckDetailDTO): PlaytestDeckInput {
  return {
    entries: deck.entries,
    commanderCard: deck.commander?.card ?? null,
    startingLife: deck.deck.format === "commander" ? 40 : 20,
  };
}

interface DragPayload {
  instanceId: string;
  from: ZoneName;
  /** Dónde dentro de la carta se agarró al arrastrarla (en px), para que al soltarla el punto agarrado
   * quede exactamente bajo el cursor en vez de forzar la esquina superior izquierda ahí. */
  offsetX: number;
  offsetY: number;
}

function readDragPayload(e: DragEvent): DragPayload | null {
  try {
    const raw = e.dataTransfer.getData("text/plain");
    if (!raw) return null;
    return JSON.parse(raw) as DragPayload;
  } catch {
    return null;
  }
}

function allowDrop(e: DragEvent) {
  e.preventDefault();
}

function clampPercent(v: number): number {
  return Math.min(94, Math.max(0, v));
}

type ContextMenuItem =
  | { kind: "action"; label: string; onSelect: () => void }
  | { kind: "counter"; label: string; value: number; onAdjust: (delta: number) => void }
  | { kind: "custom"; render: (close: () => void) => ReactNode };

type ContextMenuTarget = { kind: "card"; instanceId: string; zone: ZoneName } | { kind: "library" };

interface ContextMenuState {
  x: number;
  y: number;
  // Se guarda solo el "objetivo" (qué carta/zona), no los items ya construidos: así se recalculan
  // en cada render con el estado más reciente y los contadores no se quedan desactualizados si el
  // menú sigue abierto después de ajustar uno.
  target: ContextMenuTarget;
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
  zone,
  onClickThumb,
  onDoubleClickThumb,
  onContextMenu,
  onHoverChange,
  draggableFrom,
  style,
}: {
  instance: CardInstance;
  zone: ZoneName;
  onClickThumb?: () => void;
  onDoubleClickThumb?: () => void;
  onContextMenu?: (e: MouseEvent<HTMLDivElement>) => void;
  onHoverChange?: (instanceId: string, zone: ZoneName, hovering: boolean) => void;
  draggableFrom?: ZoneName;
  style?: CSSProperties;
}) {
  const hasCounters = instance.plusOneCounters > 0 || instance.genericCounters > 0;
  return (
    <div
      className="playtest-card"
      style={style}
      draggable={!!draggableFrom}
      onDragStart={
        draggableFrom
          ? (e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const payload: DragPayload = {
                instanceId: instance.instanceId,
                from: draggableFrom,
                offsetX: e.clientX - rect.left,
                offsetY: e.clientY - rect.top,
              };
              e.dataTransfer.setData("text/plain", JSON.stringify(payload));
            }
          : undefined
      }
      onContextMenu={onContextMenu}
      onMouseEnter={() => onHoverChange?.(instance.instanceId, zone, true)}
      onMouseLeave={() => onHoverChange?.(instance.instanceId, zone, false)}
    >
      <span
        className={`playtest-card__thumb-wrap${instance.tapped ? " playtest-card__thumb-wrap--tapped" : ""}`}
        onClick={onClickThumb}
        onDoubleClick={onDoubleClickThumb}
      >
        <CardThumb
          src={instance.card.images.small}
          previewSrc={instance.card.images.normal}
          alt={instance.card.name}
          className="card-thumb card-thumb--playtest"
        />
      </span>
      {hasCounters && (
        <div className="playtest-card__counters-badge">
          {instance.plusOneCounters > 0 && <span>+1/+1 {instance.plusOneCounters}</span>}
          {instance.genericCounters > 0 && <span>Ctr {instance.genericCounters}</span>}
        </div>
      )}
    </div>
  );
}

function LibraryPile({
  count,
  onDraw,
  onContextMenu,
}: {
  count: number;
  onDraw: () => void;
  onContextMenu: (e: MouseEvent<HTMLDivElement>) => void;
}) {
  if (count === 0) {
    return (
      <div className="playtest-pile" onContextMenu={onContextMenu}>
        <span className="playtest-pile__label">Mazo</span>
        <span className="playtest-card-back playtest-card-back--empty" />
      </div>
    );
  }
  return (
    <div className="playtest-pile" onContextMenu={onContextMenu}>
      <span className="playtest-pile__label">Mazo</span>
      <span className="playtest-card-back" onClick={onDraw} title="Robar 1 (click derecho para más opciones)">
        <img src={CARD_BACK_URL} alt="Reverso del mazo" className="playtest-card-back__img" />
        <span className="playtest-card-back__count">{count}</span>
      </span>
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
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const hoveredCardRef = useRef<{ instanceId: string; zone: ZoneName } | null>(null);

  function setHoveredCard(instanceId: string, zone: ZoneName, hovering: boolean) {
    if (hovering) {
      hoveredCardRef.current = { instanceId, zone };
    } else if (hoveredCardRef.current?.instanceId === instanceId) {
      hoveredCardRef.current = null;
    }
  }

  useEffect(() => {
    if (deckQuery.data && !state) {
      setState(createInitialState(buildDeckInput(deckQuery.data)));
    }
  }, [deckQuery.data, state]);

  // Atajos de teclado: D (robar) y U (enderezar todo) son globales; T/G/E/H/L/B actúan sobre la
  // carta bajo el cursor en ese momento. move()/dispatch() son estables (siempre despachan sobre el
  // estado más reciente vía setState funcional), así que no hace falta re-crear este listener.
  useEffect(() => {
    function isTypingTarget(el: Element | null): boolean {
      if (!el) return false;
      const tag = el.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || (el as HTMLElement).isContentEditable;
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTypingTarget(document.activeElement)) return;

      const key = e.key.toLowerCase();
      if (key === "d") {
        e.preventDefault();
        dispatch({ type: "draw" });
        return;
      }
      if (key === "u") {
        e.preventDefault();
        dispatch({ type: "untapAll" });
        return;
      }

      const hovered = hoveredCardRef.current;
      if (!hovered) return;
      const { instanceId, zone } = hovered;

      if (key === "t" && zone === "battlefield") {
        e.preventDefault();
        dispatch({ type: "toggleTap", instanceId });
      } else if (key === "g" && zone !== "graveyard") {
        e.preventDefault();
        move(instanceId, zone, "graveyard");
      } else if (key === "e" && zone !== "exile") {
        e.preventDefault();
        move(instanceId, zone, "exile");
      } else if (key === "h" && zone !== "hand") {
        e.preventDefault();
        move(instanceId, zone, "hand");
      } else if (key === "l" && zone !== "library") {
        e.preventDefault();
        move(instanceId, zone, "library", true);
      } else if (key === "b" && zone !== "library") {
        e.preventDefault();
        move(instanceId, zone, "library", false);
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!contextMenu) return;
    function close() {
      setContextMenu(null);
    }
    function closeOnEscape(e: KeyboardEvent) {
      if (e.key === "Escape") setContextMenu(null);
    }
    document.addEventListener("click", close);
    document.addEventListener("contextmenu", close);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("contextmenu", close);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [contextMenu]);

  function dispatch(action: PlaytestAction) {
    setState((prev) => (prev ? playtestReducer(prev, action) : prev));
  }

  if (deckQuery.isLoading) return <LoadingState label="Cargando mazo…" />;
  if (deckQuery.isError || !deckQuery.data) return <ErrorState message="No se pudo cargar el mazo." />;
  if (!state) return <LoadingState label="Barajando…" />;

  function move(instanceId: string, from: ZoneName, to: ZoneName, toTop = false, position?: { x: number; y: number }) {
    dispatch({ type: "move", instanceId, from, to, toTop, position });
  }

  function openContextMenu(e: MouseEvent<HTMLElement>, target: ContextMenuTarget) {
    e.preventDefault();
    e.stopPropagation();
    const x = Math.max(4, Math.min(e.clientX, window.innerWidth - 180));
    const y = Math.max(4, Math.min(e.clientY, window.innerHeight - 260));
    setContextMenu({ x, y, target });
  }

  /** Menú contextual de una carta según en qué zona esté; el comandante siempre puede volver al mando. */
  function cardMenuItems(instance: CardInstance, zone: ZoneName): ContextMenuItem[] {
    const items: ContextMenuItem[] = [];
    const isCommander = instance.instanceId === state!.commanderInstanceId;

    if (zone === "hand") {
      items.push(
        { kind: "action", label: "Jugar", onSelect: () => move(instance.instanceId, "hand", "battlefield") },
        { kind: "action", label: "Descartar", onSelect: () => move(instance.instanceId, "hand", "graveyard") },
        { kind: "action", label: "Exiliar", onSelect: () => move(instance.instanceId, "hand", "exile") },
      );
    } else if (zone === "battlefield") {
      items.push(
        { kind: "action", label: "Mano", onSelect: () => move(instance.instanceId, "battlefield", "hand") },
        { kind: "action", label: "Cementerio", onSelect: () => move(instance.instanceId, "battlefield", "graveyard") },
        { kind: "action", label: "Exilio", onSelect: () => move(instance.instanceId, "battlefield", "exile") },
        {
          kind: "counter",
          label: "+1/+1",
          value: instance.plusOneCounters,
          onAdjust: (delta) => dispatch({ type: "adjustCounter", instanceId: instance.instanceId, kind: "plusOne", delta }),
        },
        {
          kind: "counter",
          label: "Ctr",
          value: instance.genericCounters,
          onAdjust: (delta) => dispatch({ type: "adjustCounter", instanceId: instance.instanceId, kind: "generic", delta }),
        },
      );
    } else if (zone === "graveyard") {
      items.push(
        { kind: "action", label: "Mano", onSelect: () => move(instance.instanceId, "graveyard", "hand") },
        { kind: "action", label: "Campo de batalla", onSelect: () => move(instance.instanceId, "graveyard", "battlefield") },
        { kind: "action", label: "Exilio", onSelect: () => move(instance.instanceId, "graveyard", "exile") },
        { kind: "action", label: "Mazo (arriba)", onSelect: () => move(instance.instanceId, "graveyard", "library", true) },
      );
    } else if (zone === "exile") {
      items.push(
        { kind: "action", label: "Mano", onSelect: () => move(instance.instanceId, "exile", "hand") },
        { kind: "action", label: "Campo de batalla", onSelect: () => move(instance.instanceId, "exile", "battlefield") },
        { kind: "action", label: "Cementerio", onSelect: () => move(instance.instanceId, "exile", "graveyard") },
        { kind: "action", label: "Mazo (arriba)", onSelect: () => move(instance.instanceId, "exile", "library", true) },
      );
    } else if (zone === "library") {
      items.push({ kind: "action", label: "A la mano", onSelect: () => move(instance.instanceId, "library", "hand") });
    } else if (zone === "command") {
      const tax = state!.commanderCastCount * 2;
      items.push({
        kind: "action",
        label: tax > 0 ? `Lanzar (+${tax} de impuesto)` : "Lanzar",
        onSelect: () => move(instance.instanceId, "command", "battlefield"),
      });
    }

    if (isCommander && zone !== "command") {
      items.push({ kind: "action", label: "Volver al mando", onSelect: () => move(instance.instanceId, zone, "command") });
    }

    return items;
  }

  function libraryMenuItems(): ContextMenuItem[] {
    return [
      { kind: "action", label: "Robar 1", onSelect: () => dispatch({ type: "draw" }) },
      { kind: "action", label: "Ver mazo", onSelect: () => setViewingLibrary(true) },
      {
        kind: "custom",
        render: (close) => (
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <input
              type="number"
              min={1}
              max={state!.zones.library.length}
              value={lookCount}
              onChange={(ev) => setLookCount(Number(ev.target.value))}
              style={{ width: 44, padding: "2px 4px", textAlign: "center" }}
            />
            <button
              type="button"
              className="edition-link"
              onClick={() => {
                const n = Math.max(1, Math.min(lookCount, state!.zones.library.length));
                setPeeking(state!.zones.library.slice(0, n));
                setLookDecisions({});
                close();
              }}
            >
              Mirar
            </button>
          </div>
        ),
      },
    ];
  }

  function dropOnZone(e: DragEvent, to: ZoneName, toTop = false) {
    e.preventDefault();
    const payload = readDragPayload(e);
    if (!payload || payload.from === to) return;
    move(payload.instanceId, payload.from, to, toTop);
  }

  function dropOnBattlefield(e: DragEvent) {
    e.preventDefault();
    const payload = readDragPayload(e);
    if (!payload) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = clampPercent(((e.clientX - rect.left - payload.offsetX) / rect.width) * 100);
    const y = clampPercent(((e.clientY - rect.top - payload.offsetY) / rect.height) * 100);
    if (payload.from === "battlefield") {
      dispatch({ type: "reposition", instanceId: payload.instanceId, x, y });
    } else {
      move(payload.instanceId, payload.from, "battlefield", false, { x, y });
    }
  }

  /** Doble click en una tierra de la mano: va directa a la esquina superior izquierda del campo. Cualquier otra carta se juega tal cual (sin comprobar maná). */
  function handleHandDoubleClick(instance: CardInstance) {
    const isLand = (instance.card.typeLine ?? "").includes("Land");
    if (isLand) {
      move(instance.instanceId, "hand", "battlefield", false, { x: 4, y: 4 });
    } else {
      move(instance.instanceId, "hand", "battlefield");
    }
  }

  // Comprobación automática de maná — desactivada a petición del usuario (ya no se usa desde Jugar/Lanzar/doble
  // click), pero se deja el código por si se quiere reactivar más adelante.
  // /**
  //  * Comprueba si hay tierras sin tocar suficientes para pagar el coste de la carta y,
  //  * si las hay, las tapa automáticamente al jugarla. Es una aproximación (no entiende
  //  * costes reducidos, X, ni tierras raras que no digan "Add" claramente en su texto),
  //  * así que si no encuentra maná suficiente deja elegir si jugarla igualmente.
  //  */
  // function handlePlay(instance: CardInstance, from: ZoneName) {
  //   const cost = parseManaCost(instance.card.manaCost);
  //   if (isFreeToPlay(cost)) {
  //     move(instance.instanceId, from, "battlefield");
  //     return;
  //   }
  //   const untappedLands = state!.zones.battlefield.filter(
  //     (c) => !c.tapped && (c.card.typeLine ?? "").includes("Land"),
  //   );
  //   const landInfo = untappedLands.map((l) => ({ instanceId: l.instanceId, colors: landProducedColors(l.card) }));
  //   const tapPlan = selectLandsForCost(cost, landInfo);
  //   if (!tapPlan) {
  //     const proceed = confirm(
  //       `No detecto maná suficiente para ${instance.card.name} (coste ${instance.card.manaCost ?? "?"}). ¿Jugarla igualmente sin tapar tierras?`,
  //     );
  //     if (!proceed) return;
  //     move(instance.instanceId, from, "battlefield");
  //     return;
  //   }
  //   dispatch({ type: "playWithMana", instanceId: instance.instanceId, from, tapInstanceIds: tapPlan });
  // }

  const zoneModalInstances = viewingZone ? state.zones[viewingZone] : [];
  const graveyardTop = state.zones.graveyard[state.zones.graveyard.length - 1];
  const exileTop = state.zones.exile[state.zones.exile.length - 1];
  const commander = state.zones.command[0];
  const isCommanderDeck = deckQuery.data.deck.format === "commander";

  const activeMenuItems: ContextMenuItem[] = !contextMenu
    ? []
    : contextMenu.target.kind === "library"
      ? libraryMenuItems()
      : (() => {
          const target = contextMenu.target;
          const inst = state.zones[target.zone].find((c) => c.instanceId === target.instanceId);
          return inst ? cardMenuItems(inst, target.zone) : [];
        })();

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
        <div className="playtest-battlefield-free" onDragOver={allowDrop} onDrop={dropOnBattlefield}>
          {state.zones.battlefield.length === 0 && (
            <p className="state-message" style={{ margin: 0 }}>
              Todavía no has jugado ninguna carta. Arrastra una carta aquí, o haz doble click en una tierra de tu
              mano.
            </p>
          )}
          {state.zones.battlefield.map((instance) => (
            <CardTile
              key={instance.instanceId}
              instance={instance}
              zone="battlefield"
              draggableFrom="battlefield"
              style={{ position: "absolute", left: `${instance.x ?? 4}%`, top: `${instance.y ?? 4}%` }}
              onClickThumb={() => dispatch({ type: "toggleTap", instanceId: instance.instanceId })}
              onContextMenu={(e) => openContextMenu(e, { kind: "card", instanceId: instance.instanceId, zone: "battlefield" })}
              onHoverChange={setHoveredCard}
            />
          ))}
        </div>
      </div>

      <div className="playtest-hand-and-piles">
        <div className="card-surface playtest-hand-panel">
          <h2 style={{ fontSize: "0.85rem", margin: "0 0 8px" }}>Mano · {state.zones.hand.length}</h2>
          {state.zones.hand.length === 0 ? (
            <p className="state-message" style={{ margin: 0 }}>
              No tienes cartas en la mano.
            </p>
          ) : (
            <div
              className="playtest-row playtest-hand-row"
              onDragOver={allowDrop}
              onDrop={(e) => dropOnZone(e, "hand")}
            >
              {state.zones.hand.map((instance) => (
                <CardTile
                  key={instance.instanceId}
                  instance={instance}
                  zone="hand"
                  draggableFrom="hand"
                  onDoubleClickThumb={() => handleHandDoubleClick(instance)}
                  onContextMenu={(e) => openContextMenu(e, { kind: "card", instanceId: instance.instanceId, zone: "hand" })}
                  onHoverChange={setHoveredCard}
                />
              ))}
            </div>
          )}
        </div>

        <div className="playtest-piles-row">
          <div onDragOver={allowDrop} onDrop={(e) => dropOnZone(e, "library", true)}>
            <LibraryPile
              count={state.zones.library.length}
              onDraw={() => dispatch({ type: "draw" })}
              onContextMenu={(e) => openContextMenu(e, { kind: "library" })}
            />
          </div>

          {isCommanderDeck &&
            (commander ? (
              <div className="playtest-pile">
                <span className="playtest-pile__label">Mando</span>
                <CardTile
                  instance={commander}
                  zone="command"
                  draggableFrom="command"
                  onContextMenu={(e) => openContextMenu(e, { kind: "card", instanceId: commander.instanceId, zone: "command" })}
                  onHoverChange={setHoveredCard}
                />
              </div>
            ) : (
              <EmptyPile label="Mando" />
            ))}

          <div onDragOver={allowDrop} onDrop={(e) => dropOnZone(e, "graveyard")}>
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
          </div>

          <div onDragOver={allowDrop} onDrop={(e) => dropOnZone(e, "exile")}>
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
                zone="library"
                draggableFrom="library"
                onContextMenu={(e) => openContextMenu(e, { kind: "card", instanceId: instance.instanceId, zone: "library" })}
                onHoverChange={setHoveredCard}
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
                zone={viewingZone}
                draggableFrom={viewingZone}
                onContextMenu={(e) => openContextMenu(e, { kind: "card", instanceId: instance.instanceId, zone: viewingZone })}
                onHoverChange={setHoveredCard}
              />
            ))}
          </div>
        </Modal>
      )}

      {contextMenu && (
        <div
          className="playtest-context-menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
        >
          {activeMenuItems.map((item, i) => {
            if (item.kind === "action") {
              return (
                <button
                  key={i}
                  type="button"
                  className="playtest-context-menu__item"
                  onClick={() => {
                    item.onSelect();
                    setContextMenu(null);
                  }}
                >
                  {item.label}
                </button>
              );
            }
            if (item.kind === "counter") {
              return (
                <div key={i} className="playtest-context-menu__counter">
                  <CounterRow label={item.label} value={item.value} onAdjust={item.onAdjust} />
                </div>
              );
            }
            return (
              <div key={i} className="playtest-context-menu__custom">
                {item.render(() => setContextMenu(null))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
