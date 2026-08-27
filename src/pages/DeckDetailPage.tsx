import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CardIdentifySearch } from "../components/CardIdentifySearch";
import { CardThumb } from "../components/CardThumb";
import { ColorPips } from "../components/ColorPips";
import { ErrorState, LoadingState } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import { OwnershipPrompt } from "../components/OwnershipPrompt";
import { SetIcon } from "../components/SetIcon";
import type { DeckCardViewDTO, IdentifyCandidateDTO, PreconDiffResultDTO } from "../lib/api";
import { apiClient } from "../lib/apiClient";
import type { CardListNavState } from "../lib/cardListNav";
import { primaryTypeLabel, TYPE_GROUP_ORDER } from "../lib/cardType";
import { formatEur } from "../lib/format";
import { useCollapsedTypeGroups } from "../lib/useCollapsedTypeGroups";

const DECK_COLUMN_COUNT = 6;

type PendingAction =
  | { type: "addCard"; candidate: IdentifyCandidateDTO }
  | { type: "setCommander"; candidate: IdentifyCandidateDTO };

export function DeckDetailPage() {
  const { id } = useParams<{ id: string }>();
  const deckId = id!;
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [nameDraft, setNameDraft] = useState("");
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [resolving, setResolving] = useState(false);
  const [pickingCover, setPickingCover] = useState(false);
  const [diffResult, setDiffResult] = useState<PreconDiffResultDTO | null>(null);
  const [showingDiff, setShowingDiff] = useState(false);
  const { collapsed, toggle: toggleGroup } = useCollapsedTypeGroups();

  const deckQuery = useQuery({
    queryKey: ["deck", deckId],
    queryFn: () => apiClient.getDeck(deckId),
  });

  useEffect(() => {
    if (deckQuery.data) setNameDraft(deckQuery.data.deck.name);
  }, [deckQuery.data]);

  function invalidateDeck() {
    queryClient.invalidateQueries({ queryKey: ["deck", deckId] });
    queryClient.invalidateQueries({ queryKey: ["decks"] });
  }

  const renameMutation = useMutation({
    mutationFn: (name: string) => apiClient.updateDeck(deckId, { name }),
    onSuccess: invalidateDeck,
  });

  const setCommanderMutation = useMutation({
    mutationFn: (cardId: string | null) => apiClient.updateDeck(deckId, { commanderCardId: cardId }),
    onSuccess: invalidateDeck,
  });

  const setCoverMutation = useMutation({
    mutationFn: (cardId: string | null) => apiClient.updateDeck(deckId, { coverCardId: cardId }),
    onSuccess: invalidateDeck,
  });

  const diffMutation = useMutation({
    mutationFn: () => apiClient.getPreconDiff(deckId),
    onSuccess: (result) => {
      setDiffResult(result);
      setShowingDiff(true);
    },
  });

  const addCardMutation = useMutation({
    mutationFn: (cardId: string) => apiClient.addCardToDeck(deckId, { cardId, quantity: 1 }),
    onSuccess: invalidateDeck,
  });

  const setQuantityMutation = useMutation({
    mutationFn: ({ cardId, quantity }: { cardId: string; quantity: number }) =>
      apiClient.setDeckCardQuantity(deckId, cardId, quantity),
    onSuccess: invalidateDeck,
  });

  const removeCardMutation = useMutation({
    mutationFn: (cardId: string) => apiClient.removeCardFromDeck(deckId, cardId),
    onSuccess: invalidateDeck,
  });

  const deleteDeckMutation = useMutation({
    mutationFn: () => apiClient.deleteDeck(deckId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["decks"] });
      navigate("/decks");
    },
  });

  async function handleCandidateSelected(type: PendingAction["type"], candidate: IdentifyCandidateDTO) {
    const ownership = await apiClient.getCardOwnership(candidate.card.oracleId);
    if (ownership.ownedQuantity > 0) {
      performAction(type, candidate.card.id);
    } else {
      setPendingAction({ type, candidate });
    }
  }

  function performAction(type: PendingAction["type"], cardId: string) {
    if (type === "addCard") addCardMutation.mutate(cardId);
    else setCommanderMutation.mutate(cardId);
  }

  async function resolvePendingAction(resolution: "collection" | "wishlist") {
    if (!pendingAction) return;
    setResolving(true);
    try {
      const cardId = pendingAction.candidate.card.id;
      if (resolution === "collection") {
        await apiClient.addInventoryItem({ cardId, quantity: 1 });
        queryClient.invalidateQueries({ queryKey: ["inventory"] });
        queryClient.invalidateQueries({ queryKey: ["inventory-value"] });
      } else {
        await apiClient.addWishlistItem({ cardId, quantity: 1 });
        queryClient.invalidateQueries({ queryKey: ["wishlist"] });
      }
      performAction(pendingAction.type, cardId);
    } finally {
      setPendingAction(null);
      setResolving(false);
    }
  }

  const groups = useMemo(() => {
    const entries = deckQuery.data?.entries ?? [];
    const byType = new Map<string, DeckCardViewDTO[]>();
    for (const entry of entries) {
      const label = primaryTypeLabel(entry.card?.typeLine);
      if (!byType.has(label)) byType.set(label, []);
      byType.get(label)!.push(entry);
    }
    return TYPE_GROUP_ORDER.filter((label) => byType.has(label)).map((label) => ({
      label,
      items: byType.get(label)!,
    }));
  }, [deckQuery.data]);

  if (deckQuery.isLoading) return <LoadingState label="Cargando mazo…" />;
  if (deckQuery.isError || !deckQuery.data) return <ErrorState message="No se pudo cargar el mazo." />;

  const { deck, commander, coverCard, entries, validation, totalValueEur } = deckQuery.data;
  const isCommander = deck.format === "commander";

  const flatIds = [
    ...(commander ? [commander.cardId] : []),
    ...groups.flatMap((g) => g.items.map((e) => e.cardId)),
  ];
  const listNavState: CardListNavState = { ids: flatIds, backTo: `/decks/${deckId}`, backLabel: `a ${deck.name}` };

  return (
    <div>
      <p>
        <Link to="/decks">← Volver a mazos</Link>
      </p>

      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <input
          value={nameDraft}
          onChange={(e) => setNameDraft(e.target.value)}
          onBlur={() => {
            if (nameDraft.trim() && nameDraft !== deck.name) renameMutation.mutate(nameDraft.trim());
          }}
          style={{
            fontSize: "1.5rem",
            fontWeight: 700,
            border: "none",
            background: "transparent",
            padding: 0,
            flex: "1 1 200px",
            minWidth: 0,
          }}
        />
        <span className="rarity-badge">{isCommander ? "Commander" : "Standard"}</span>
        {validation.legal ? (
          <span className="rarity-badge" style={{ background: "var(--success-bg)", color: "var(--success)" }}>
            Legal
          </span>
        ) : (
          <span className="rarity-badge" style={{ background: "var(--danger-bg)", color: "var(--danger)" }}>
            No legal
          </span>
        )}
        {deck.sourcePreconDeckId && (
          <button
            type="button"
            className="btn"
            onClick={() => diffMutation.mutate()}
            disabled={diffMutation.isPending}
          >
            {diffMutation.isPending ? "Comparando…" : "Comparar con el precon original"}
          </button>
        )}
        <button
          type="button"
          className="btn btn-danger"
          style={{ marginLeft: "auto" }}
          onClick={() => {
            if (confirm(`¿Eliminar el mazo "${deck.name}"?`)) deleteDeckMutation.mutate();
          }}
        >
          Eliminar mazo
        </button>
      </div>

      {diffMutation.isError && <ErrorState message="No se pudo comparar el mazo con el precon original." />}

      <p className="card-meta" style={{ margin: "0.4rem 0 1.25rem" }}>
        {entries.reduce((n, e) => n + e.quantity, 0) + (commander ? 1 : 0)} cartas · valor aprox.{" "}
        {formatEur(totalValueEur)}
      </p>

      {!validation.legal && (
        <div className="card-surface" style={{ padding: "0.9rem", marginBottom: "1.25rem", borderColor: "var(--danger)" }}>
          <strong style={{ color: "var(--danger)" }}>Este mazo no es legal:</strong>
          <ul style={{ margin: "0.4rem 0 0", paddingLeft: "1.2rem" }}>
            {validation.violations.map((v, i) => (
              <li key={i} className="card-meta" style={{ color: "var(--danger)" }}>
                {v.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {isCommander && (
        <div style={{ marginBottom: "1.5rem" }}>
          <h2 style={{ fontSize: "1rem", marginBottom: 8 }}>Comandante</h2>
          {commander?.card ? (
            <div className="card-surface" style={{ padding: "0.75rem" }}>
              <div className="candidate-card" style={{ border: "none", padding: 0 }}>
                <Link
                  to={`/cards/${commander.cardId}`}
                  state={listNavState}
                  className="card-row"
                  style={{ textDecoration: "none", color: "inherit", flex: 1, minWidth: 0 }}
                >
                  <CardThumb
                    src={commander.card.images.small}
                    previewSrc={commander.card.images.normal}
                    alt={commander.card.name}
                  />
                  <div>
                    <div className="card-name">{commander.card.name}</div>
                    <div className="card-meta" style={{ display: "flex", alignItems: "center", gap: 5 }}>
                      <SetIcon setCode={commander.card.setCode} title={commander.card.setName} />
                      {commander.card.setName} · <ColorPips colors={commander.card.colorIdentity} />
                    </div>
                  </div>
                </Link>
                <button
                  type="button"
                  className="edition-link"
                  style={{ marginLeft: "auto" }}
                  onClick={() => setCommanderMutation.mutate(null)}
                >
                  quitar
                </button>
              </div>
            </div>
          ) : (
            <div>
              <p className="state-message">Todavía no has elegido comandante.</p>
              <CardIdentifySearch
                placeholder="Nombre del comandante"
                onSelect={(candidate) => handleCandidateSelected("setCommander", candidate)}
              />
            </div>
          )}
        </div>
      )}

      {!isCommander && (
        <div style={{ marginBottom: "1.5rem" }}>
          <h2 style={{ fontSize: "1rem", marginBottom: 8 }}>Portada</h2>
          {coverCard ? (
            <div className="card-surface" style={{ padding: "0.75rem" }}>
              <div className="candidate-card" style={{ border: "none", padding: 0 }}>
                <Link
                  to={`/cards/${coverCard.id}`}
                  className="card-row"
                  style={{ textDecoration: "none", color: "inherit", flex: 1, minWidth: 0 }}
                >
                  <CardThumb src={coverCard.images.small} previewSrc={coverCard.images.normal} alt={coverCard.name} />
                  <div>
                    <div className="card-name">{coverCard.name}</div>
                    <div className="card-meta" style={{ display: "flex", alignItems: "center", gap: 5 }}>
                      <SetIcon setCode={coverCard.setCode} title={coverCard.setName} />
                      {coverCard.setName}
                    </div>
                  </div>
                </Link>
                <button
                  type="button"
                  className="edition-link"
                  style={{ marginLeft: "auto" }}
                  onClick={() => setCoverMutation.mutate(null)}
                >
                  quitar
                </button>
              </div>
            </div>
          ) : (
            <div>
              <p className="state-message">Este mazo todavía no tiene portada.</p>
              <button type="button" className="edition-link" onClick={() => setPickingCover(true)}>
                + Elegir carta de portada
              </button>
            </div>
          )}
        </div>
      )}

      <h2 style={{ fontSize: "1rem", marginBottom: 8 }}>Cartas del mazo</h2>

      {entries.length === 0 && <p className="state-message">Todavía no hay cartas en este mazo.</p>}

      {entries.length > 0 && (
        <div className="card-surface" style={{ marginBottom: "1.25rem" }}>
          <table className="inventory-table">
            <thead>
              <tr>
                <th>Carta</th>
                <th>Color</th>
                <th>Cantidad</th>
                <th>Tienes</th>
                <th>Precio</th>
                <th></th>
              </tr>
            </thead>
            {groups.map((group) => {
              const isCollapsed = collapsed.has(group.label);
              return (
                <tbody key={group.label}>
                  <tr className="type-group-header">
                    <td colSpan={DECK_COLUMN_COUNT}>
                      <button
                        type="button"
                        className="type-group-header__btn"
                        onClick={() => toggleGroup(group.label)}
                      >
                        <span className={`type-group-header__chevron${isCollapsed ? " collapsed" : ""}`}>▾</span>
                        {group.label} · {group.items.length}
                      </button>
                    </td>
                  </tr>
                  {!isCollapsed &&
                    group.items.map((entry: DeckCardViewDTO) => (
                      <tr key={entry.cardId}>
                        <td className="cell-primary">
                          <Link
                            to={`/cards/${entry.cardId}`}
                            state={listNavState}
                            className="card-row"
                            style={{ textDecoration: "none", color: "inherit" }}
                          >
                            {entry.card && (
                              <CardThumb
                                src={entry.card.images.small}
                                previewSrc={entry.card.images.normal}
                                alt={entry.card.name}
                              />
                            )}
                            <div>
                              <div className="card-name">{entry.card?.name ?? "—"}</div>
                              <div className="card-meta" style={{ display: "flex", alignItems: "center", gap: 4 }}>
                                {entry.card && <SetIcon setCode={entry.card.setCode} title={entry.card.setName} />}
                                {entry.card?.setCode.toUpperCase()}
                              </div>
                            </div>
                          </Link>
                        </td>
                        <td data-label="Color">{entry.card && <ColorPips colors={entry.card.colorIdentity} />}</td>
                        <td data-label="Cantidad">
                          <div className="qty-controls">
                            <button
                              type="button"
                              disabled={entry.quantity <= 1}
                              onClick={() =>
                                setQuantityMutation.mutate({ cardId: entry.cardId, quantity: entry.quantity - 1 })
                              }
                            >
                              −
                            </button>
                            {entry.quantity}
                            <button
                              type="button"
                              onClick={() =>
                                setQuantityMutation.mutate({ cardId: entry.cardId, quantity: entry.quantity + 1 })
                              }
                            >
                              +
                            </button>
                          </div>
                        </td>
                        <td
                          data-label="Tienes"
                          className={entry.ownedQuantity < entry.quantity ? "state-message--error" : "card-meta"}
                        >
                          {entry.ownedQuantity}
                        </td>
                        <td data-label="Precio">{formatEur(entry.latestPrice?.eur)}</td>
                        <td className="cell-actions">
                          <button
                            type="button"
                            className="btn btn-danger"
                            onClick={() => removeCardMutation.mutate(entry.cardId)}
                          >
                            Quitar
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              );
            })}
          </table>
        </div>
      )}

      <h2 style={{ fontSize: "1rem", marginBottom: 8 }}>Añadir carta</h2>
      <CardIdentifySearch onSelect={(candidate) => handleCandidateSelected("addCard", candidate)} />

      {pendingAction && (
        <OwnershipPrompt
          card={pendingAction.candidate.card}
          busy={resolving}
          onAddToCollection={() => resolvePendingAction("collection")}
          onAddToWishlist={() => resolvePendingAction("wishlist")}
          onClose={() => setPendingAction(null)}
        />
      )}

      {pickingCover && (
        <Modal title="Elegir carta de portada" onClose={() => setPickingCover(false)}>
          <CardIdentifySearch
            onSelect={(candidate) => {
              setCoverMutation.mutate(candidate.card.id);
              setPickingCover(false);
            }}
          />
        </Modal>
      )}

      {showingDiff && diffResult && (
        <Modal title={`Comparar con "${diffResult.preconDeckName}"`} onClose={() => setShowingDiff(false)}>
          {diffResult.missing.length === 0 && diffResult.extra.length === 0 ? (
            <p className="state-message">Este mazo es idéntico al precon original.</p>
          ) : (
            <>
              {diffResult.missing.length > 0 && (
                <div style={{ marginBottom: "1.25rem" }}>
                  <h3 style={{ fontSize: "0.95rem", marginBottom: 6 }}>Cartas que faltan del precon original</h3>
                  <ul style={{ margin: 0, paddingLeft: "1.2rem" }}>
                    {diffResult.missing.map((entry) => (
                      <li key={entry.cardId} className="card-meta">
                        {entry.name} — necesitas {entry.preconQuantity - entry.deckQuantity} más (tienes{" "}
                        {entry.deckQuantity} de {entry.preconQuantity})
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {diffResult.extra.length > 0 && (
                <div>
                  <h3 style={{ fontSize: "0.95rem", marginBottom: 6 }}>Cartas que hay que quitar</h3>
                  <ul style={{ margin: 0, paddingLeft: "1.2rem" }}>
                    {diffResult.extra.map((entry) => (
                      <li key={entry.cardId} className="card-meta">
                        {entry.name} — quita {entry.deckQuantity - entry.preconQuantity} (tienes {entry.deckQuantity},
                        el precon lleva {entry.preconQuantity})
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </Modal>
      )}
    </div>
  );
}
