import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CardGridItem } from "../components/CardGridItem";
import { CardIdentifySearch } from "../components/CardIdentifySearch";
import { CardThumb } from "../components/CardThumb";
import { ColorPips } from "../components/ColorPips";
import { HoverCardName } from "../components/HoverCardName";
import { ErrorState, LoadingState } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import { OwnershipPrompt } from "../components/OwnershipPrompt";
import { PrintingPicker } from "../components/PrintingPicker";
import { SetIcon } from "../components/SetIcon";
import { ViewModeToggle } from "../components/ViewModeToggle";
import type { CardDTO, DeckCardViewDTO, PreconDiffEntryDTO, PreconDiffResultDTO, PrintingDTO } from "../lib/api";
import { ApiError } from "../lib/api";
import { apiClient } from "../lib/apiClient";
import type { CardListNavState } from "../lib/cardListNav";
import { primaryTypeLabel, TYPE_GROUP_ORDER } from "../lib/cardType";
import { formatEur } from "../lib/format";
import { useCollapsedTypeGroups } from "../lib/useCollapsedTypeGroups";
import { useViewMode } from "../lib/useViewMode";

function groupByType(entries: PreconDiffEntryDTO[]) {
  const byType = new Map<string, PreconDiffEntryDTO[]>();
  for (const entry of entries) {
    const label = primaryTypeLabel(entry.card?.typeLine);
    if (!byType.has(label)) byType.set(label, []);
    byType.get(label)!.push(entry);
  }
  return TYPE_GROUP_ORDER.filter((label) => byType.has(label)).map((label) => ({
    label,
    items: byType.get(label)!,
  }));
}

export function DeckDetailPage() {
  const { id } = useParams<{ id: string }>();
  const deckId = id!;
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [nameDraft, setNameDraft] = useState("");
  const [pendingCommanderCard, setPendingCommanderCard] = useState<CardDTO | null>(null);
  const [resolving, setResolving] = useState(false);
  const [pickingCover, setPickingCover] = useState(false);
  // Cartas nuevas del borrador que no están ni en tu colección ni en buscados — se
  // comprueba solo al guardar el mazo (no carta a carta al añadirlas), y se enseñan
  // todas juntas en una sola ventana para decidir de una vez.
  const [ownershipReview, setOwnershipReview] = useState<CardDTO[] | null>(null);
  const [editingPrinting, setEditingPrinting] = useState<{
    name: string;
    currentCardId: string;
    onSelect: (printing: PrintingDTO) => void;
  } | null>(null);
  const [diffResult, setDiffResult] = useState<PreconDiffResultDTO | null>(null);
  const [showingDiff, setShowingDiff] = useState(false);
  const [showingExport, setShowingExport] = useState(false);
  const [exportCopied, setExportCopied] = useState(false);
  const [exportCopyFailed, setExportCopyFailed] = useState(false);
  const exportTextareaRef = useRef<HTMLTextAreaElement>(null);
  // Las cartas del mazo se editan en un borrador local (añadir/quitar/cantidad/edición) y
  // solo se guardan de verdad al pulsar "Guardar cambios" — antes cada click hacía una
  // llamada a la API al instante, lo que obligaba a "pensar" en cada carta añadida en vez
  // de poder construir la lista tranquilamente y confirmar al final.
  const [draftEntries, setDraftEntries] = useState<DeckCardViewDTO[] | null>(null);
  const [savingEntries, setSavingEntries] = useState(false);
  const [saveEntriesError, setSaveEntriesError] = useState<string | null>(null);
  const { collapsed, toggle: toggleGroup } = useCollapsedTypeGroups();
  const { mode: viewMode, setMode: setViewMode } = useViewMode("deck-cards");

  const deckQuery = useQuery({
    queryKey: ["deck", deckId],
    queryFn: () => apiClient.getDeck(deckId),
  });

  const tokensQuery = useQuery({
    queryKey: ["deck-tokens", deckId],
    queryFn: () => apiClient.getDeckTokens(deckId),
  });

  useEffect(() => {
    if (deckQuery.data) setNameDraft(deckQuery.data.deck.name);
  }, [deckQuery.data]);

  // Solo se siembra el borrador cuando todavía no existe (primera carga, o justo después
  // de guardar, momento en el que se pone a null a propósito para releerlo ya guardado) —
  // así un refetch de fondo (p.ej. al recuperar el foco de la pestaña) nunca pisa cambios
  // sin guardar.
  useEffect(() => {
    if (deckQuery.data && draftEntries === null) {
      setDraftEntries(deckQuery.data.entries);
    }
  }, [deckQuery.data, draftEntries]);

  function invalidateDeck() {
    queryClient.invalidateQueries({ queryKey: ["deck", deckId] });
    queryClient.invalidateQueries({ queryKey: ["decks"] });
    // Los tokens que un mazo puede generar dependen de qué cartas tiene guardadas —
    // sin esto se quedaban con la lista de antes de la última carta añadida/quitada.
    queryClient.invalidateQueries({ queryKey: ["deck-tokens", deckId] });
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

  const deleteDeckMutation = useMutation({
    mutationFn: () => apiClient.deleteDeck(deckId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["decks"] });
      navigate("/decks");
    },
  });

  // Añadir una carta al borrador no comprueba la colección al instante — eso obligaba a
  // "pensar" en cada carta. La comprobación (¿la tienes? ¿la añadimos a colección o a
  // buscados?) se hace de una vez para todas las cartas nuevas al pulsar "Guardar cambios".
  function addCardToDraft(card: CardDTO) {
    setDraftEntries((prev) => {
      const list = prev ?? [];
      const idx = list.findIndex((e) => e.cardId === card.id);
      if (idx >= 0) {
        const copy = [...list];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [...list, { cardId: card.id, quantity: 1, card, latestPrice: null, ownedQuantity: 1 }];
    });
  }

  function setDraftQuantity(cardId: string, quantity: number) {
    setDraftEntries((prev) => (prev ?? []).map((e) => (e.cardId === cardId ? { ...e, quantity } : e)));
  }

  function removeDraftCard(cardId: string) {
    setDraftEntries((prev) => (prev ?? []).filter((e) => e.cardId !== cardId));
  }

  /** Cambiar la edición/arte de una entrada ya en el borrador: si la nueva impresión ya
   * estaba en la lista (con otro cardId), se fusionan las cantidades en esa entrada. */
  function swapDraftPrinting(oldCardId: string, printing: PrintingDTO) {
    setDraftEntries((prev) => {
      const list = prev ?? [];
      const oldIdx = list.findIndex((e) => e.cardId === oldCardId);
      if (oldIdx === -1 || oldCardId === printing.card.id) return list;
      const oldEntry = list[oldIdx];
      const withoutOld = list.filter((_, i) => i !== oldIdx);
      const existingIdx = withoutOld.findIndex((e) => e.cardId === printing.card.id);
      if (existingIdx >= 0) {
        const copy = [...withoutOld];
        copy[existingIdx] = { ...copy[existingIdx], quantity: copy[existingIdx].quantity + oldEntry.quantity };
        return copy;
      }
      return [
        ...withoutOld,
        { ...oldEntry, cardId: printing.card.id, card: printing.card, latestPrice: printing.latestPrice },
      ];
    });
  }

  // El comandante sigue siendo una acción inmediata y aparte (no pasa por el borrador de
  // cartas), así que conserva su comprobación de colección de una en una, de siempre.
  async function handleCommanderCandidate(card: CardDTO) {
    const ownership = await apiClient.getCardOwnership(card.oracleId);
    if (ownership.ownedQuantity > 0 || ownership.wishlistQuantity > 0) {
      setCommanderMutation.mutate(card.id);
    } else {
      setPendingCommanderCard(card);
    }
  }

  async function resolveCommanderOwnership(resolution: "collection" | "wishlist") {
    if (!pendingCommanderCard) return;
    setResolving(true);
    try {
      const card = pendingCommanderCard;
      if (resolution === "collection") {
        await apiClient.addInventoryItem({ cardId: card.id, quantity: 1 });
        queryClient.invalidateQueries({ queryKey: ["inventory"] });
        queryClient.invalidateQueries({ queryKey: ["inventory-value"] });
      } else {
        await apiClient.addWishlistItem({ cardId: card.id, quantity: 1 });
        queryClient.invalidateQueries({ queryKey: ["wishlist"] });
      }
      setCommanderMutation.mutate(card.id);
    } finally {
      setPendingCommanderCard(null);
      setResolving(false);
    }
  }

  /** Decide qué hacer con una carta nueva del mazo durante la revisión previa a guardar. */
  async function handleOwnershipDecision(card: CardDTO, resolution: "collection" | "wishlist") {
    if (resolution === "collection") {
      await apiClient.addInventoryItem({ cardId: card.id, quantity: 1 });
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
      queryClient.invalidateQueries({ queryKey: ["inventory-value"] });
    } else {
      await apiClient.addWishlistItem({ cardId: card.id, quantity: 1 });
      queryClient.invalidateQueries({ queryKey: ["wishlist"] });
    }
    setOwnershipReview((prev) => (prev ? prev.filter((c) => c.id !== card.id) : prev));
  }

  if (deckQuery.isLoading) return <LoadingState label="Cargando mazo…" />;
  if (deckQuery.isError || !deckQuery.data) return <ErrorState message="No se pudo cargar el mazo." />;

  const { deck, commander, coverCard, entries: savedEntries, validation, totalValueEur } = deckQuery.data;
  const entries = draftEntries ?? savedEntries;
  const isCommander = deck.format === "commander";

  const isEntriesDirty = (() => {
    if (entries.length !== savedEntries.length) return true;
    const savedMap = new Map(savedEntries.map((e) => [e.cardId, e.quantity]));
    return entries.some((e) => savedMap.get(e.cardId) !== e.quantity);
  })();

  /** Formato de texto plano estándar ("1 Nombre en inglés" por línea) para importar
   * el mazo en otras webs/aplicaciones. El nombre de Card ya es siempre el canónico
   * en inglés de Scryfall (aunque se haya buscado en español), así que no hace falta
   * traducir nada aquí. */
  const exportText = [
    ...(commander?.card ? [`1 ${commander.card.name}`] : []),
    ...entries.map((e) => `${e.quantity} ${e.card?.name ?? "?"}`),
  ].join("\n");

  /** Botón "Guardar cambios": si hay cartas nuevas que no están ni en tu colección ni en
   * buscados, primero se abre la ventana de revisión y se espera — el guardado de verdad
   * (persistEntries) se dispara desde ahí. Si no hay ninguna nueva "desconocida", se
   * guarda directamente. */
  async function handleSaveEntries() {
    const newCards = entries
      .filter((e) => !savedEntries.some((s) => s.cardId === e.cardId))
      .map((e) => e.card)
      .filter((c): c is CardDTO => c !== null);

    if (newCards.length > 0) {
      setSavingEntries(true);
      setSaveEntriesError(null);
      try {
        const unknown: CardDTO[] = [];
        for (const card of newCards) {
          const ownership = await apiClient.getCardOwnership(card.oracleId);
          if (ownership.ownedQuantity === 0 && ownership.wishlistQuantity === 0) unknown.push(card);
        }
        if (unknown.length > 0) {
          setOwnershipReview(unknown);
          setSavingEntries(false);
          return;
        }
      } catch (err) {
        setSaveEntriesError(err instanceof ApiError ? err.message : "No se pudo comprobar tu colección.");
        setSavingEntries(false);
        return;
      }
    }

    await persistEntries();
  }

  async function persistEntries() {
    setSavingEntries(true);
    setSaveEntriesError(null);
    try {
      const savedMap = new Map(savedEntries.map((e) => [e.cardId, e.quantity]));
      const draftMap = new Map(entries.map((e) => [e.cardId, e.quantity]));

      for (const cardId of savedMap.keys()) {
        if (!draftMap.has(cardId)) {
          await apiClient.removeCardFromDeck(deckId, cardId);
        }
      }
      for (const [cardId, quantity] of draftMap) {
        const prevQuantity = savedMap.get(cardId);
        if (prevQuantity === undefined) {
          await apiClient.addCardToDeck(deckId, { cardId, quantity });
        } else if (prevQuantity !== quantity) {
          await apiClient.setDeckCardQuantity(deckId, cardId, quantity);
        }
      }
      // Se espera el refetch y se siembra el borrador con SU resultado directamente, en vez
      // de disparar invalidateQueries (async) y confiar en que un efecto aparte recoja los
      // datos frescos más tarde — si ese efecto corría antes de que el refetch terminase,
      // el borrador se re-sembraba con datos todavía viejos y se quedaba "sucio" para
      // siempre (nunca vuelve a sembrar una vez que deja de ser null).
      const fresh = await deckQuery.refetch();
      setDraftEntries(fresh.data ? fresh.data.entries : null);
      queryClient.invalidateQueries({ queryKey: ["decks"] });
      queryClient.invalidateQueries({ queryKey: ["deck-tokens", deckId] });
      setOwnershipReview(null);
    } catch (err) {
      setSaveEntriesError(err instanceof ApiError ? err.message : "No se pudieron guardar los cambios.");
    } finally {
      setSavingEntries(false);
    }
  }

  function handleDiscardEntries() {
    setDraftEntries(savedEntries);
    setSaveEntriesError(null);
  }

  const groups = TYPE_GROUP_ORDER.filter((label) => entries.some((e) => primaryTypeLabel(e.card?.typeLine) === label)).map(
    (label) => ({
      label,
      items: entries.filter((e) => primaryTypeLabel(e.card?.typeLine) === label),
    }),
  );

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
        <Link to={`/decks/${deckId}/playtest`} className="btn">
          Playtest
        </Link>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setExportCopied(false);
            setExportCopyFailed(false);
            setShowingExport(true);
          }}
        >
          Exportar
        </button>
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
        <div style={{ marginBottom: "0.9rem" }}>
          <h2 style={{ fontSize: "1rem", marginBottom: 4 }}>Comandante</h2>
          {commander?.card ? (
            <div className="card-surface commander-showcase">
              <Link to={`/cards/${commander.cardId}`} state={listNavState}>
                <CardThumb
                  src={commander.card.images.normal}
                  previewSrc={commander.card.images.normal}
                  alt={commander.card.name}
                  className="card-thumb card-thumb--commander"
                />
              </Link>
              <div>
                <Link
                  to={`/cards/${commander.cardId}`}
                  state={listNavState}
                  className="card-name"
                  style={{ textDecoration: "none", color: "inherit", fontSize: "1.05rem" }}
                >
                  {commander.card.name}
                </Link>
                <div className="card-meta" style={{ display: "flex", alignItems: "center", gap: 5, margin: "4px 0 10px" }}>
                  <SetIcon setCode={commander.card.setCode} title={commander.card.setName} />
                  {commander.card.setName} · <ColorPips colors={commander.card.colorIdentity} />
                </div>
                <button
                  type="button"
                  className="edition-link"
                  style={{ marginRight: 10 }}
                  onClick={() =>
                    setEditingPrinting({
                      name: commander.card!.name,
                      currentCardId: commander.cardId,
                      onSelect: (printing) => {
                        setCommanderMutation.mutate(printing.card.id);
                        setEditingPrinting(null);
                      },
                    })
                  }
                >
                  cambiar edición
                </button>
                <button type="button" className="edition-link" onClick={() => setCommanderMutation.mutate(null)}>
                  quitar
                </button>
              </div>
            </div>
          ) : (
            <div>
              <p className="state-message">Todavía no has elegido comandante.</p>
              <CardIdentifySearch
                placeholder="Nombre del comandante"
                onSelect={(candidate) => handleCommanderCandidate(candidate)}
              />
            </div>
          )}
        </div>
      )}

      {!isCommander && (
        <div style={{ marginBottom: "0.9rem" }}>
          <h2 style={{ fontSize: "1rem", marginBottom: 4 }}>Portada</h2>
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
                  onClick={() =>
                    setEditingPrinting({
                      name: coverCard.name,
                      currentCardId: coverCard.id,
                      onSelect: (printing) => {
                        setCoverMutation.mutate(printing.card.id);
                        setEditingPrinting(null);
                      },
                    })
                  }
                >
                  cambiar edición
                </button>
                <button type="button" className="edition-link" onClick={() => setCoverMutation.mutate(null)}>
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

      {tokensQuery.data && tokensQuery.data.tokens.length > 0 && (
        <div style={{ marginBottom: "1.25rem" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.5rem" }}>
            <h2 style={{ fontSize: "1rem", margin: 0 }}>Tokens</h2>
            {isEntriesDirty && (
              <span className="card-meta" style={{ fontStyle: "italic" }}>
                (según lo guardado — guarda los cambios para actualizarlos)
              </span>
            )}
          </div>
          {viewMode === "grid" ? (
            <div className="card-grid">
              {tokensQuery.data.tokens.map((token) => (
                <CardGridItem
                  key={token.id}
                  to={`/cards/${token.id}`}
                  image={token.images.small}
                  previewImage={token.images.normal}
                  name={token.name}
                  colors={token.colorIdentity}
                />
              ))}
            </div>
          ) : (
            <div className="deck-list-columns">
              <div className="deck-list-group">
                {tokensQuery.data.tokens.map((token) => (
                  <div key={token.id} className="deck-list-item">
                    <Link to={`/cards/${token.id}`} className="deck-list-item__link">
                      <HoverCardName name={token.name} previewSrc={token.images.normal} />
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", marginBottom: "0.9rem" }}>
        <h2 style={{ fontSize: "1rem", margin: 0, flexShrink: 0 }}>Añadir carta</h2>
        <div style={{ flex: "1 1 320px", minWidth: 0 }}>
          <CardIdentifySearch onSelect={(candidate) => addCardToDraft(candidate)} />
        </div>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          flexWrap: "wrap",
          margin: "0.4rem 0 8px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <h2 style={{ fontSize: "1rem", margin: 0 }}>Cartas del mazo</h2>
          {isEntriesDirty && (
            <>
              <span className="card-meta">Cambios sin guardar</span>
              <button type="button" className="btn" disabled={savingEntries} onClick={handleSaveEntries}>
                {savingEntries ? "Guardando…" : "Guardar cambios"}
              </button>
              <button type="button" className="btn btn-secondary" disabled={savingEntries} onClick={handleDiscardEntries}>
                Descartar cambios
              </button>
            </>
          )}
        </div>
        <ViewModeToggle mode={viewMode} onChange={setViewMode} />
      </div>

      {saveEntriesError && <ErrorState message={saveEntriesError} />}

      {entries.length === 0 && <p className="state-message">Todavía no hay cartas en este mazo.</p>}

      {entries.length > 0 && viewMode === "grid" && (
        <div style={{ marginBottom: "1.25rem" }}>
          {groups.map((group) => {
            const isCollapsed = collapsed.has(group.label);
            return (
              <div key={group.label} style={{ marginBottom: "1rem" }}>
                <button
                  type="button"
                  className="type-group-header__btn deck-list-group__header"
                  onClick={() => toggleGroup(group.label)}
                >
                  <span className={`type-group-header__chevron${isCollapsed ? " collapsed" : ""}`}>▾</span>
                  {group.label} · {group.items.length}
                </button>
                {!isCollapsed && (
                  <div className="card-grid">
                    {group.items.map((entry: DeckCardViewDTO) => (
                      <div key={entry.cardId} style={{ position: "relative" }}>
                        <CardGridItem
                          to={`/cards/${entry.cardId}`}
                          state={listNavState}
                          image={entry.card?.images.small}
                          previewImage={entry.card?.images.normal}
                          name={entry.card?.name ?? "—"}
                          colors={entry.card?.colorIdentity ?? []}
                        />
                        {entry.card && (
                          <button
                            type="button"
                            className="card-grid-item__edition-btn"
                            title="Cambiar edición/arte"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setEditingPrinting({
                                name: entry.card!.name,
                                currentCardId: entry.cardId,
                                onSelect: (printing) => {
                                  swapDraftPrinting(entry.cardId, printing);
                                  setEditingPrinting(null);
                                },
                              });
                            }}
                          >
                            ⇄
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {entries.length > 0 && viewMode === "list" && (
        <div className="deck-list-columns" style={{ marginBottom: "1.25rem" }}>
          {groups.map((group) => {
            const isCollapsed = collapsed.has(group.label);
            return (
              <div key={group.label} className="deck-list-group">
                <button
                  type="button"
                  className="type-group-header__btn deck-list-group__header"
                  onClick={() => toggleGroup(group.label)}
                >
                  <span className={`type-group-header__chevron${isCollapsed ? " collapsed" : ""}`}>▾</span>
                  {group.label} · {group.items.length}
                </button>
                {!isCollapsed &&
                  group.items.map((entry: DeckCardViewDTO) => (
                    <div key={entry.cardId} className="deck-list-item">
                      <Link to={`/cards/${entry.cardId}`} state={listNavState} className="deck-list-item__link">
                        <span
                          className={`deck-list-item__qty${entry.ownedQuantity < entry.quantity ? " deck-list-item__qty--short" : ""}`}
                          title={
                            entry.ownedQuantity < entry.quantity
                              ? `Tienes ${entry.ownedQuantity} de ${entry.quantity}`
                              : undefined
                          }
                        >
                          {entry.quantity}×
                        </span>
                        <HoverCardName name={entry.card?.name ?? "—"} previewSrc={entry.card?.images.normal} />
                      </Link>
                      <span className="deck-list-item__actions">
                        <button
                          type="button"
                          disabled={entry.quantity <= 1}
                          title="Quitar una copia"
                          onClick={() => setDraftQuantity(entry.cardId, entry.quantity - 1)}
                        >
                          −
                        </button>
                        <button
                          type="button"
                          title="Añadir una copia"
                          onClick={() => setDraftQuantity(entry.cardId, entry.quantity + 1)}
                        >
                          +
                        </button>
                        {entry.card && (
                          <button
                            type="button"
                            title="Cambiar edición/arte"
                            onClick={() =>
                              setEditingPrinting({
                                name: entry.card!.name,
                                currentCardId: entry.cardId,
                                onSelect: (printing) => {
                                  swapDraftPrinting(entry.cardId, printing);
                                  setEditingPrinting(null);
                                },
                              })
                            }
                          >
                            ⇄
                          </button>
                        )}
                        <button type="button" title="Quitar del mazo" onClick={() => removeDraftCard(entry.cardId)}>
                          ×
                        </button>
                      </span>
                    </div>
                  ))}
              </div>
            );
          })}
        </div>
      )}

      {pendingCommanderCard && (
        <OwnershipPrompt
          card={pendingCommanderCard}
          busy={resolving}
          onAddToCollection={() => resolveCommanderOwnership("collection")}
          onAddToWishlist={() => resolveCommanderOwnership("wishlist")}
          onClose={() => setPendingCommanderCard(null)}
        />
      )}

      {editingPrinting && (
        <Modal title={`Elegir edición de ${editingPrinting.name}`} onClose={() => setEditingPrinting(null)}>
          <PrintingPicker
            name={editingPrinting.name}
            currentCardId={editingPrinting.currentCardId}
            onSelect={editingPrinting.onSelect}
          />
        </Modal>
      )}

      {ownershipReview && (
        <Modal
          title={`Cartas nuevas para tu colección (${ownershipReview.length})`}
          onClose={() => setOwnershipReview(null)}
          wide
        >
          <p className="card-meta" style={{ margin: "0 0 10px" }}>
            No tienes estas cartas ni en tu colección ni en buscados todavía — decide qué hacer con cada una (o
            déjalas así) y luego continúa para guardar el mazo.
          </p>
          {ownershipReview.length === 0 ? (
            <p className="state-message">Ya has decidido qué hacer con todas.</p>
          ) : (
            <div className="playtest-row">
              {ownershipReview.map((card) => (
                <div key={card.id} className="playtest-card">
                  <CardThumb src={card.images.small} previewSrc={card.images.normal} alt={card.name} />
                  <span className="card-meta" style={{ textAlign: "center" }}>
                    {card.name}
                  </span>
                  <div className="playtest-card__actions">
                    <button
                      type="button"
                      className="edition-link"
                      onClick={() => handleOwnershipDecision(card, "collection")}
                    >
                      + colección
                    </button>
                    <button
                      type="button"
                      className="edition-link"
                      onClick={() => handleOwnershipDecision(card, "wishlist")}
                    >
                      + buscados
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div style={{ marginTop: 16, display: "flex", justifyContent: "flex-end" }}>
            <button type="button" className="btn" disabled={savingEntries} onClick={persistEntries}>
              {savingEntries ? "Guardando…" : "Continuar y guardar mazo"}
            </button>
          </div>
        </Modal>
      )}

      {pickingCover && (
        <Modal title="Elegir carta de portada" onClose={() => setPickingCover(false)}>
          <CardIdentifySearch
            onSelect={(card) => {
              setCoverMutation.mutate(card.id);
              setPickingCover(false);
            }}
          />
        </Modal>
      )}

      {showingExport && (
        <Modal title="Exportar mazo" onClose={() => setShowingExport(false)}>
          <p className="card-meta" style={{ margin: "0 0 10px" }}>
            Texto plano listo para importar en otras páginas o aplicaciones.
          </p>
          <textarea
            ref={exportTextareaRef}
            readOnly
            value={exportText}
            rows={Math.min(20, exportText.split("\n").length + 1)}
            style={{ width: "100%", fontFamily: "monospace", resize: "vertical" }}
            onFocus={(e) => e.currentTarget.select()}
          />
          <div style={{ marginTop: 12, display: "flex", justifyContent: "flex-end", alignItems: "center", gap: "0.6rem" }}>
            {exportCopyFailed && (
              <span className="card-meta">No se pudo copiar automáticamente — selecciona el texto y usa Cmd/Ctrl+C.</span>
            )}
            <button
              type="button"
              className="btn"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(exportText);
                  setExportCopied(true);
                  setExportCopyFailed(false);
                } catch {
                  exportTextareaRef.current?.select();
                  setExportCopyFailed(true);
                }
              }}
            >
              {exportCopied ? "¡Copiado!" : "Copiar al portapapeles"}
            </button>
          </div>
        </Modal>
      )}

      {showingDiff && diffResult && (
        <Modal title={`Comparar con "${diffResult.preconDeckName}"`} onClose={() => setShowingDiff(false)} wide>
          {diffResult.missing.length === 0 && diffResult.extra.length === 0 ? (
            <p className="state-message">Este mazo es idéntico al precon original.</p>
          ) : (
            <div className="precon-diff-columns">
              <div>
                <h3 style={{ fontSize: "0.95rem", marginBottom: 8, color: "var(--danger)" }}>
                  Quitar ({diffResult.extra.length})
                </h3>
                {diffResult.extra.length === 0 ? (
                  <p className="state-message">No sobra ninguna carta.</p>
                ) : (
                  groupByType(diffResult.extra).map((group) => (
                    <div key={group.label} className="precon-diff-group">
                      <div className="precon-diff-group__label">{group.label}</div>
                      {group.items.map((entry) => (
                        <div key={entry.cardId} className="precon-diff-row">
                          <CardThumb src={entry.card?.images.small} alt={entry.name} />
                          <span className="card-name">{entry.name}</span>
                          <span className="precon-diff-row__qty precon-diff-row__qty--remove">
                            −{entry.deckQuantity - entry.preconQuantity}
                          </span>
                        </div>
                      ))}
                    </div>
                  ))
                )}
              </div>

              <div>
                <h3 style={{ fontSize: "0.95rem", marginBottom: 8, color: "var(--success)" }}>
                  Meter ({diffResult.missing.length})
                </h3>
                {diffResult.missing.length === 0 ? (
                  <p className="state-message">No falta ninguna carta.</p>
                ) : (
                  groupByType(diffResult.missing).map((group) => (
                    <div key={group.label} className="precon-diff-group">
                      <div className="precon-diff-group__label">{group.label}</div>
                      {group.items.map((entry) => (
                        <div key={entry.cardId} className="precon-diff-row">
                          <CardThumb src={entry.card?.images.small} alt={entry.name} />
                          <span className="card-name">{entry.name}</span>
                          <span className="precon-diff-row__qty precon-diff-row__qty--add">
                            +{entry.preconQuantity - entry.deckQuantity}
                          </span>
                        </div>
                      ))}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
