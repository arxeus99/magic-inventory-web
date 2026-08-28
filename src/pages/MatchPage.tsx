import { useQuery } from "@tanstack/react-query";
import type { CSSProperties, DragEvent, MouseEvent, ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CardThumb } from "../components/CardThumb";
import { ErrorState, LoadingState } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import { useAuth } from "../lib/AuthContext";
import type { MatchAction, MatchCardInstanceDTO, MatchDTO, MatchPlayerDTO, MatchZoneName } from "../lib/api";
import { ApiError } from "../lib/api";
import { apiClient } from "../lib/apiClient";
import { authStorage } from "../lib/authStorage";
import { connectMatchSocket, type MatchSocket } from "../lib/matchSocket";

// Reverso oficial de Magic servido por Scryfall — mismo dominio que el resto de imágenes de carta de la app.
const CARD_BACK_URL = "https://cards.scryfall.io/back.png";

interface DragPayload {
  instanceId: string;
  from: MatchZoneName;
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

interface ContextMenuTarget {
  instanceId: string;
  zone: MatchZoneName;
}

interface ContextMenuState {
  x: number;
  y: number;
  // Solo el "objetivo" (qué carta/zona), no los items ya construidos: así se recalculan en cada
  // render con el estado más reciente y los contadores no se quedan desactualizados si el menú
  // sigue abierto después de ajustar uno.
  target: ContextMenuTarget;
}

function CounterRow({ label, value, onAdjust }: { label: string; value: number; onAdjust: (delta: number) => void }) {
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

function CompactPile({
  label,
  topCard,
  count,
  onClick,
}: {
  label: string;
  topCard: MatchCardInstanceDTO["card"] | null;
  count: number;
  onClick?: () => void;
}) {
  return (
    <div className="playtest-pile" onClick={onClick} style={onClick ? { cursor: "pointer" } : undefined}>
      <span className="playtest-pile__label">
        {label} · {count}
      </span>
      {topCard ? (
        <span className="playtest-card-back-wrap">
          <CardThumb src={topCard.images.small} alt={topCard.name} className="card-thumb card-thumb--playtest" />
        </span>
      ) : (
        <span className="playtest-card-back playtest-card-back--empty" />
      )}
    </div>
  );
}

function MatchCardTile({
  instance,
  zone,
  interactive,
  onClickThumb,
  onDoubleClickThumb,
  onContextMenu,
  onHoverChange,
  style,
}: {
  instance: MatchCardInstanceDTO;
  zone: MatchZoneName;
  /** Falso para las cartas de un rival: solo se ven, no se pueden arrastrar/tapar/hacer click derecho. */
  interactive: boolean;
  onClickThumb?: () => void;
  onDoubleClickThumb?: () => void;
  onContextMenu?: (e: MouseEvent<HTMLDivElement>) => void;
  onHoverChange?: (instanceId: string, zone: MatchZoneName, hovering: boolean) => void;
  style?: CSSProperties;
}) {
  const hasCounters = instance.plusOneCounters > 0 || instance.genericCounters > 0;
  return (
    <div
      className="playtest-card"
      style={style}
      draggable={interactive}
      onDragStart={
        interactive
          ? (e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const payload: DragPayload = {
                instanceId: instance.instanceId,
                from: zone,
                offsetX: e.clientX - rect.left,
                offsetY: e.clientY - rect.top,
              };
              e.dataTransfer.setData("text/plain", JSON.stringify(payload));
            }
          : undefined
      }
      onContextMenu={interactive ? onContextMenu : undefined}
      onMouseEnter={interactive ? () => onHoverChange?.(instance.instanceId, zone, true) : undefined}
      onMouseLeave={interactive ? () => onHoverChange?.(instance.instanceId, zone, false) : undefined}
    >
      <span
        className={`playtest-card__thumb-wrap${instance.tapped ? " playtest-card__thumb-wrap--tapped" : ""}`}
        onClick={interactive ? onClickThumb : undefined}
        onDoubleClick={interactive ? onDoubleClickThumb : undefined}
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

export function MatchPage() {
  const { id } = useParams<{ id: string }>();
  const matchId = id!;
  const { user } = useAuth();

  const [match, setMatch] = useState<MatchDTO | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [pickingToken, setPickingToken] = useState(false);
  const [lookCount, setLookCount] = useState(3);
  const [peeking, setPeeking] = useState<MatchCardInstanceDTO[] | null>(null);
  const [peekError, setPeekError] = useState<string | null>(null);
  const [lookDecisions, setLookDecisions] = useState<Record<string, "top" | "bottom" | "graveyard">>({});
  const [viewingZone, setViewingZone] = useState<{ userId: string; zone: "graveyard" | "exile" | "command" } | null>(
    null,
  );
  const socketRef = useRef<MatchSocket | null>(null);
  const hoveredCardRef = useRef<{ instanceId: string; zone: MatchZoneName } | null>(null);

  const selfDeckId = match?.players.find((p) => p.isSelf)?.deckId ?? null;
  const tokensQuery = useQuery({
    queryKey: ["deck-tokens", selfDeckId],
    queryFn: () => apiClient.getDeckTokens(selfDeckId!),
    enabled: !!selfDeckId,
  });

  function setHoveredCard(instanceId: string, zone: MatchZoneName, hovering: boolean) {
    if (hovering) {
      hoveredCardRef.current = { instanceId, zone };
    } else if (hoveredCardRef.current?.instanceId === instanceId) {
      hoveredCardRef.current = null;
    }
  }

  useEffect(() => {
    let cancelled = false;
    apiClient
      .getMatch(matchId)
      .then(({ match }) => {
        if (!cancelled) setMatch(match);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err instanceof ApiError ? err.message : "No se pudo cargar la partida.");
      });

    const token = authStorage.getToken();
    if (!token) return;
    const socket = connectMatchSocket(token);
    socketRef.current = socket;

    socket.on("connect", () => socket.emit("match:join", { matchId }));
    socket.on("match:state", (state) => {
      setMatch(state);
      setLiveError(null);
    });
    socket.on("match:error", (err) => setLiveError(err.message));

    return () => {
      socket.emit("match:leave", { matchId });
      socket.disconnect();
      socketRef.current = null;
    };
  }, [matchId]);

  function sendAction(action: MatchAction) {
    socketRef.current?.emit("match:action", { matchId, action });
  }

  function move(instanceId: string, from: MatchZoneName, to: MatchZoneName, toTop = false, position?: { x: number; y: number }) {
    sendAction({ type: "move", instanceId, from, to, toTop, position });
  }

  // Atajos de teclado: D (robar) y U (enderezar todo) son globales; T/G/E/H/L/B actúan sobre la
  // carta propia bajo el cursor (las cartas de un rival nunca activan onHoverChange). move()/
  // sendAction() son estables (leen socketRef.current, no estado cerrado por closure), así que no
  // hace falta re-crear este listener en cada render.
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
        sendAction({ type: "draw" });
        return;
      }
      if (key === "u") {
        e.preventDefault();
        sendAction({ type: "untapAll" });
        return;
      }

      const hovered = hoveredCardRef.current;
      if (!hovered) return;
      const { instanceId, zone } = hovered;

      if (key === "t" && zone === "battlefield") {
        e.preventDefault();
        sendAction({ type: "toggleTap", instanceId });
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

  function openContextMenu(e: MouseEvent<HTMLElement>, target: ContextMenuTarget) {
    e.preventDefault();
    e.stopPropagation();
    const x = Math.max(4, Math.min(e.clientX, window.innerWidth - 180));
    const y = Math.max(4, Math.min(e.clientY, window.innerHeight - 260));
    setContextMenu({ x, y, target });
  }

  /** Menú contextual de una carta propia según en qué zona esté; el comandante siempre puede volver al mando. */
  function cardMenuItems(instance: MatchCardInstanceDTO, zone: MatchZoneName, me: MatchPlayerDTO): ContextMenuItem[] {
    const items: ContextMenuItem[] = [];
    const isCommander = instance.instanceId === me.commanderInstanceId;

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
          onAdjust: (delta) => sendAction({ type: "adjustCounter", instanceId: instance.instanceId, kind: "plusOne", delta }),
        },
        {
          kind: "counter",
          label: "Ctr",
          value: instance.genericCounters,
          onAdjust: (delta) => sendAction({ type: "adjustCounter", instanceId: instance.instanceId, kind: "generic", delta }),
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
    } else if (zone === "command") {
      const tax = me.commanderCastCount * 2;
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

  function dropOnZone(e: DragEvent, to: MatchZoneName, toTop = false) {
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
      sendAction({ type: "reposition", instanceId: payload.instanceId, x, y });
    } else {
      move(payload.instanceId, payload.from, "battlefield", false, { x, y });
    }
  }

  /** Doble click en una tierra de la mano: va directa a la esquina superior izquierda del campo. Cualquier otra carta se juega tal cual. */
  function handleHandDoubleClick(instance: MatchCardInstanceDTO) {
    const isLand = (instance.card.typeLine ?? "").includes("Land");
    if (isLand) {
      move(instance.instanceId, "hand", "battlefield", false, { x: 4, y: 4 });
    } else {
      move(instance.instanceId, "hand", "battlefield");
    }
  }

  async function handleStart() {
    setStarting(true);
    try {
      const { match } = await apiClient.startMatch(matchId);
      setMatch(match);
      setLiveError(null);
    } catch (err) {
      setLiveError(err instanceof ApiError ? err.message : "No se pudo empezar la partida.");
    } finally {
      setStarting(false);
    }
  }

  if (loadError) return <ErrorState message={loadError} />;
  if (!match) return <LoadingState label="Cargando partida…" />;

  const me = match.players.find((p) => p.isSelf);
  const others = match.players.filter((p) => !p.isSelf);
  const isHost = user?.id === match.hostUserId;

  function renderBattlefield(player: MatchPlayerDTO, interactive: boolean) {
    return (
      <div
        className="playtest-battlefield-free"
        style={interactive ? undefined : { minHeight: 220 }}
        onDragOver={interactive ? allowDrop : undefined}
        onDrop={interactive ? dropOnBattlefield : undefined}
      >
        {player.battlefield.length === 0 && (
          <p className="state-message" style={{ margin: 0 }}>
            {interactive ? "Todavía no has jugado ninguna carta. Arrastra una carta aquí, o haz doble click en una tierra de tu mano." : "Sin cartas en juego."}
          </p>
        )}
        {player.battlefield.map((instance) => (
          <MatchCardTile
            key={instance.instanceId}
            instance={instance}
            zone="battlefield"
            interactive={interactive}
            style={{ position: "absolute", left: `${instance.x ?? 4}%`, top: `${instance.y ?? 4}%` }}
            onClickThumb={() => sendAction({ type: "toggleTap", instanceId: instance.instanceId })}
            onContextMenu={(e) => openContextMenu(e, { instanceId: instance.instanceId, zone: "battlefield" })}
            onHoverChange={setHoveredCard}
          />
        ))}
      </div>
    );
  }

/** Contenido de la modal de una zona pública (cementerio/exilio/mando): todas sus cartas, con
   * arrastre y menú contextual si es la propia (las de un rival son de solo lectura). */
  function renderZoneCards(player: MatchPlayerDTO, zone: "graveyard" | "exile" | "command", interactive: boolean) {
    const cards = player[zone];
    return (
      <div
        className="playtest-row"
        onDragOver={interactive ? allowDrop : undefined}
        onDrop={interactive ? (e) => dropOnZone(e, zone) : undefined}
      >
        {cards.length === 0 ? (
          <p className="state-message" style={{ margin: 0 }}>
            No hay cartas aquí.
          </p>
        ) : (
          cards.map((instance) => (
            <MatchCardTile
              key={instance.instanceId}
              instance={instance}
              zone={zone}
              interactive={interactive}
              onContextMenu={(e) => openContextMenu(e, { instanceId: instance.instanceId, zone })}
              onHoverChange={setHoveredCard}
            />
          ))
        )}
      </div>
    );
  }

  function renderPileWidget(player: MatchPlayerDTO, zone: "graveyard" | "exile" | "command", label: string) {
    const cards = player[zone];
    const top = cards[cards.length - 1] ?? null;
    return (
      <CompactPile
        label={label}
        topCard={top?.card ?? null}
        count={cards.length}
        onClick={() => setViewingZone({ userId: player.userId, zone })}
      />
    );
  }

  const activeMenuItems: ContextMenuItem[] =
    contextMenu && me
      ? (() => {
          const zoneCards =
            contextMenu.target.zone === "hand"
              ? (me.hand ?? [])
              : contextMenu.target.zone === "battlefield"
                ? me.battlefield
                : contextMenu.target.zone === "graveyard"
                  ? me.graveyard
                  : contextMenu.target.zone === "exile"
                    ? me.exile
                    : contextMenu.target.zone === "command"
                      ? me.command
                      : [];
          const inst = zoneCards.find((c) => c.instanceId === contextMenu.target.instanceId);
          return inst ? cardMenuItems(inst, contextMenu.target.zone, me) : [];
        })()
      : [];

  const pickingTokenModal = pickingToken && (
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
                  sendAction({ type: "createToken", cardId: token.id });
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
  );

  const peekingModal = peeking && (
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
            sendAction({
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
  );

  const contextMenuPortal = contextMenu && (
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
  );

  if (match.status === "active" && me) {
    return (
      <div className="match-table">
        <div className="match-table__topbar">
          <Link to="/multiplayer" className="btn btn-secondary">
            ← Volver
          </Link>
          <span className="card-meta">
            Partida {match.code} · {match.format === "commander" ? "Commander" : "Standard"}
          </span>
          <span className="card-meta">Vida</span>
          <button type="button" className="btn btn-secondary" onClick={() => sendAction({ type: "lifeDelta", amount: -1 })}>
            −
          </button>
          <strong style={{ minWidth: 24, textAlign: "center" }}>{me.life}</strong>
          <button type="button" className="btn btn-secondary" onClick={() => sendAction({ type: "lifeDelta", amount: 1 })}>
            +
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => sendAction({ type: "nextTurn" })}>
            Pasar turno
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => sendAction({ type: "mulligan" })}>
            Mulligan
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => sendAction({ type: "shuffleLibrary" })}>
            Mezclar mazo
          </button>
          {tokensQuery.data && tokensQuery.data.tokens.length > 0 && (
            <button type="button" className="btn btn-secondary" onClick={() => setPickingToken(true)}>
              Crear token
            </button>
          )}
          {me.mulligans > 0 && <span className="card-meta">Mulligans: {me.mulligans}</span>}
          {liveError && <span className="state-message state-message--error">{liveError}</span>}
          {peekError && <span className="state-message state-message--error">{peekError}</span>}
        </div>

        {others.length > 0 && (
          <div className="match-table__opponents">
            {others.map((p) => (
              <div key={p.userId} className="card-surface match-table__opponent">
                <div className="match-table__opponent-header">
                  <strong>{p.username}</strong>
                  <span className="card-meta">Vida {p.life}</span>
                  <span className="card-meta">Mano {p.handCount}</span>
                  <span className="card-meta">Mazo {p.libraryCount}</span>
                  {p.graveyard.length > 0 && renderPileWidget(p, "graveyard", "Cementerio")}
                  {p.exile.length > 0 && renderPileWidget(p, "exile", "Exilio")}
                  {p.command.length > 0 && renderPileWidget(p, "command", "Mando")}
                </div>
                <div className="match-table__opponent-battlefield">{renderBattlefield(p, false)}</div>
              </div>
            ))}
          </div>
        )}

        <div className="match-table__self-battlefield">{renderBattlefield(me, true)}</div>

        <div className="match-table__bottom">
          <div
            className="match-table__hand"
            onDragOver={allowDrop}
            onDrop={(e) => dropOnZone(e, "hand")}
          >
            {!me.hand || me.hand.length === 0 ? (
              <p className="state-message" style={{ margin: 0 }}>
                No tienes cartas en la mano.
              </p>
            ) : (
              me.hand.map((instance) => (
                <MatchCardTile
                  key={instance.instanceId}
                  instance={instance}
                  zone="hand"
                  interactive
                  onDoubleClickThumb={() => handleHandDoubleClick(instance)}
                  onContextMenu={(e) => openContextMenu(e, { instanceId: instance.instanceId, zone: "hand" })}
                  onHoverChange={setHoveredCard}
                />
              ))
            )}
          </div>

          <div className="match-table__piles">
            <div className="playtest-pile">
              <span className="playtest-pile__label">Mazo · {me.libraryCount}</span>
              <span className="playtest-card-back" onClick={() => sendAction({ type: "draw" })} title="Robar 1">
                <img src={CARD_BACK_URL} alt="Reverso del mazo" className="playtest-card-back__img" />
                <span className="playtest-card-back__count">{me.libraryCount}</span>
              </span>
              <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 2 }}>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, me.libraryCount)}
                  value={lookCount}
                  onChange={(e) => setLookCount(Number(e.target.value))}
                  style={{ width: 40, padding: "2px 4px", textAlign: "center" }}
                  disabled={me.libraryCount === 0}
                />
                <button
                  type="button"
                  className="edition-link"
                  disabled={me.libraryCount === 0}
                  onClick={async () => {
                    try {
                      const n = Math.max(1, Math.min(lookCount, me.libraryCount));
                      const { cards } = await apiClient.peekMatchLibraryTop(matchId, n);
                      setPeeking(cards);
                      setLookDecisions({});
                      setPeekError(null);
                    } catch (err) {
                      setPeekError(err instanceof ApiError ? err.message : "No se pudo mirar el mazo.");
                    }
                  }}
                >
                  Mirar
                </button>
              </div>
            </div>
            {renderPileWidget(me, "graveyard", "Cementerio")}
            {renderPileWidget(me, "exile", "Exilio")}
            {(me.command.length > 0 || match.format === "commander") && renderPileWidget(me, "command", "Mando")}
          </div>
        </div>

        {viewingZone && (() => {
          const owner = match.players.find((p) => p.userId === viewingZone.userId);
          if (!owner) return null;
          const label = viewingZone.zone === "graveyard" ? "Cementerio" : viewingZone.zone === "exile" ? "Exilio" : "Mando";
          return (
            <Modal title={`${label} de ${owner.username}`} onClose={() => setViewingZone(null)} wide>
              {renderZoneCards(owner, viewingZone.zone, owner.isSelf)}
            </Modal>
          );
        })()}

        {pickingTokenModal}
        {peekingModal}
        {contextMenuPortal}
      </div>
    );
  }

  return (
    <div>
      <p>
        <Link to="/multiplayer">← Volver al lobby</Link>
      </p>
      <h1 style={{ margin: "0 0 0.5rem" }}>
        Partida {match.code} · {match.format === "commander" ? "Commander" : "Standard"}
      </h1>

      {liveError && <ErrorState message={liveError} />}

      {match.status === "waiting" && (
        <div className="card-surface" style={{ padding: "1rem", marginBottom: "1rem" }}>
          <p>
            Código para invitar: <strong style={{ fontSize: "1.2rem" }}>{match.code}</strong>
          </p>
          <h3 style={{ fontSize: "0.9rem" }}>Jugadores ({match.players.length})</h3>
          <ul style={{ margin: "0 0 1rem" }}>
            {match.players.map((p) => (
              <li key={p.userId}>
                {p.username}
                {p.userId === match.hostUserId ? " (anfitrión)" : ""}
              </li>
            ))}
          </ul>
          {isHost ? (
            <button type="button" className="btn" disabled={match.players.length < 2 || starting} onClick={handleStart}>
              {starting ? "Empezando…" : "Empezar partida"}
            </button>
          ) : (
            <p className="state-message" style={{ margin: 0 }}>
              Esperando a que el anfitrión empiece la partida…
            </p>
          )}
        </div>
      )}

      {match.status === "finished" && <p className="state-message">Esta partida ha terminado.</p>}

    </div>
  );
}
