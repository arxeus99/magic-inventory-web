import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CardThumb } from "../components/CardThumb";
import { ErrorState, LoadingState } from "../components/LoadingState";
import { useAuth } from "../lib/AuthContext";
import type { MatchAction, MatchCardInstanceDTO, MatchDTO, MatchPlayerDTO, MatchZoneName } from "../lib/api";
import { ApiError } from "../lib/api";
import { apiClient } from "../lib/apiClient";
import { authStorage } from "../lib/authStorage";
import { connectMatchSocket, type MatchSocket } from "../lib/matchSocket";

function MatchCardTile({
  instance,
  onClickThumb,
  actions,
}: {
  instance: MatchCardInstanceDTO;
  onClickThumb?: () => void;
  actions?: { label: string; onClick: () => void }[];
}) {
  const hasCounters = instance.plusOneCounters > 0 || instance.genericCounters > 0;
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
      {hasCounters && (
        <div className="playtest-card__counters-badge">
          {instance.plusOneCounters > 0 && <span>+1/+1 {instance.plusOneCounters}</span>}
          {instance.genericCounters > 0 && <span>Ctr {instance.genericCounters}</span>}
        </div>
      )}
      {actions && actions.length > 0 && (
        <div className="playtest-card__actions">
          {actions.map((action) => (
            <button key={action.label} type="button" className="edition-link" onClick={action.onClick}>
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function PublicZoneRow({
  label,
  zone,
  cards,
  onAction,
  extraDestinations,
}: {
  label: string;
  zone: MatchZoneName;
  cards: MatchCardInstanceDTO[];
  onAction: (action: MatchAction) => void;
  extraDestinations: { label: string; to: MatchZoneName }[];
}) {
  if (cards.length === 0) return null;
  return (
    <div style={{ marginTop: "0.75rem" }}>
      <h3 style={{ fontSize: "0.8rem", margin: "0 0 6px" }}>
        {label} · {cards.length}
      </h3>
      <div className="playtest-row">
        {cards.map((instance) => (
          <MatchCardTile
            key={instance.instanceId}
            instance={instance}
            actions={extraDestinations.map((dest) => ({
              label: dest.label,
              onClick: () => onAction({ type: "move", instanceId: instance.instanceId, from: zone, to: dest.to }),
            }))}
          />
        ))}
      </div>
    </div>
  );
}

function MiniPile({ label, cards }: { label: string; cards: MatchCardInstanceDTO[] }) {
  if (cards.length === 0) return null;
  const top = cards[cards.length - 1];
  return (
    <div className="playtest-pile">
      <span className="playtest-pile__label">
        {label} · {cards.length}
      </span>
      <CardThumb src={top.card.images.small} alt={top.card.name} className="card-thumb card-thumb--playtest" />
    </div>
  );
}

function SelfArea({ player, onAction }: { player: MatchPlayerDTO; onAction: (action: MatchAction) => void }) {
  return (
    <div className="card-surface" style={{ padding: "0.75rem", marginBottom: "1rem" }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: "0.75rem" }}>
        <strong>Tú ({player.username})</strong>
        <span className="card-meta">Vida</span>
        <button type="button" className="btn btn-secondary" onClick={() => onAction({ type: "lifeDelta", amount: -1 })}>
          −
        </button>
        <strong style={{ minWidth: 24, textAlign: "center" }}>{player.life}</strong>
        <button type="button" className="btn btn-secondary" onClick={() => onAction({ type: "lifeDelta", amount: 1 })}>
          +
        </button>
        <button type="button" className="btn" onClick={() => onAction({ type: "draw" })}>
          Robar carta
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => onAction({ type: "nextTurn" })}>
          Pasar turno (enderezar y robar)
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => onAction({ type: "mulligan" })}>
          Mulligan
        </button>
        <span className="card-meta">Mazo · {player.libraryCount}</span>
        {player.mulligans > 0 && <span className="card-meta">Mulligans: {player.mulligans}</span>}
      </div>

      <h3 style={{ fontSize: "0.85rem", margin: "0 0 6px" }}>Campo de batalla · {player.battlefield.length}</h3>
      {player.battlefield.length === 0 ? (
        <p className="state-message" style={{ margin: "0 0 0.75rem" }}>
          Todavía no has jugado ninguna carta.
        </p>
      ) : (
        <div className="playtest-row" style={{ marginBottom: "0.75rem" }}>
          {player.battlefield.map((instance) => (
            <MatchCardTile
              key={instance.instanceId}
              instance={instance}
              onClickThumb={() => onAction({ type: "toggleTap", instanceId: instance.instanceId })}
              actions={[
                { label: "Mano", onClick: () => onAction({ type: "move", instanceId: instance.instanceId, from: "battlefield", to: "hand" }) },
                {
                  label: "Cementerio",
                  onClick: () => onAction({ type: "move", instanceId: instance.instanceId, from: "battlefield", to: "graveyard" }),
                },
                { label: "Exilio", onClick: () => onAction({ type: "move", instanceId: instance.instanceId, from: "battlefield", to: "exile" }) },
              ]}
            />
          ))}
        </div>
      )}

      <h3 style={{ fontSize: "0.85rem", margin: "0 0 6px" }}>Mano · {player.handCount}</h3>
      {!player.hand || player.hand.length === 0 ? (
        <p className="state-message" style={{ margin: 0 }}>
          No tienes cartas en la mano.
        </p>
      ) : (
        <div className="playtest-row">
          {player.hand.map((instance) => (
            <MatchCardTile
              key={instance.instanceId}
              instance={instance}
              actions={[
                { label: "Jugar", onClick: () => onAction({ type: "move", instanceId: instance.instanceId, from: "hand", to: "battlefield" }) },
                { label: "Descartar", onClick: () => onAction({ type: "move", instanceId: instance.instanceId, from: "hand", to: "graveyard" }) },
                { label: "Exiliar", onClick: () => onAction({ type: "move", instanceId: instance.instanceId, from: "hand", to: "exile" }) },
              ]}
            />
          ))}
        </div>
      )}

      <PublicZoneRow
        label="Cementerio"
        zone="graveyard"
        cards={player.graveyard}
        onAction={onAction}
        extraDestinations={[
          { label: "Mano", to: "hand" },
          { label: "Campo", to: "battlefield" },
          { label: "Exilio", to: "exile" },
        ]}
      />
      <PublicZoneRow
        label="Exilio"
        zone="exile"
        cards={player.exile}
        onAction={onAction}
        extraDestinations={[
          { label: "Mano", to: "hand" },
          { label: "Campo", to: "battlefield" },
          { label: "Cementerio", to: "graveyard" },
        ]}
      />
      <PublicZoneRow
        label="Mando"
        zone="command"
        cards={player.command}
        onAction={onAction}
        extraDestinations={[{ label: "Lanzar", to: "battlefield" }]}
      />
    </div>
  );
}

function OpponentPanel({ player }: { player: MatchPlayerDTO }) {
  return (
    <div className="card-surface" style={{ padding: "0.75rem", marginBottom: "0.75rem" }}>
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: "0.5rem" }}>
        <strong>{player.username}</strong>
        <span className="card-meta">Vida {player.life}</span>
        <span className="card-meta">Mano {player.handCount}</span>
        <span className="card-meta">Mazo {player.libraryCount}</span>
      </div>
      {player.battlefield.length === 0 ? (
        <p className="state-message" style={{ margin: 0 }}>
          Sin cartas en juego.
        </p>
      ) : (
        <div className="playtest-row">
          {player.battlefield.map((instance) => (
            <MatchCardTile key={instance.instanceId} instance={instance} />
          ))}
        </div>
      )}
      {(player.graveyard.length > 0 || player.exile.length > 0 || player.command.length > 0) && (
        <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", marginTop: "0.5rem" }}>
          <MiniPile label="Cementerio" cards={player.graveyard} />
          <MiniPile label="Exilio" cards={player.exile} />
          <MiniPile label="Mando" cards={player.command} />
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
  const socketRef = useRef<MatchSocket | null>(null);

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

      {match.status === "active" && me && (
        <>
          {others.length > 0 && (
            <div style={{ marginBottom: "1rem" }}>
              {others.map((p) => (
                <OpponentPanel key={p.userId} player={p} />
              ))}
            </div>
          )}
          <SelfArea player={me} onAction={sendAction} />
        </>
      )}
    </div>
  );
}
