import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CardGridItem } from "../components/CardGridItem";
import { CardThumb } from "../components/CardThumb";
import { ColorPips } from "../components/ColorPips";
import { ErrorState, LoadingState } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import { PrintingPicker } from "../components/PrintingPicker";
import { RarityBadge } from "../components/RarityBadge";
import { SetFilterDropdown } from "../components/SetFilterDropdown";
import { SetIcon } from "../components/SetIcon";
import { ViewModeToggle } from "../components/ViewModeToggle";
import { apiClient } from "../lib/apiClient";
import type { CardListNavState } from "../lib/cardListNav";
import { primaryTypeLabel, TYPE_GROUP_ORDER } from "../lib/cardType";
import { formatEur } from "../lib/format";
import { useCollapsedTypeGroups } from "../lib/useCollapsedTypeGroups";
import { useViewMode } from "../lib/useViewMode";
import type { InventoryItemViewDTO, InventorySortField, ManaColor, SortDirection } from "../lib/api";
import { MANA_COLORS, RARITIES } from "../lib/api";

const PAGE_SIZE = 50;
const COLUMN_COUNT = 8;

export function InventoryPage() {
  const [nameInput, setNameInput] = useState("");
  const [name, setName] = useState("");
  const [colors, setColors] = useState<ManaColor[]>([]);
  const [rarity, setRarity] = useState("");
  const [setCode, setSetCode] = useState("");
  const [sortBy, setSortBy] = useState<InventorySortField>("createdAt");
  const [sortDir, setSortDir] = useState<SortDirection>("desc");
  const [page, setPage] = useState(0);
  const [pageJump, setPageJump] = useState("");
  const [editingItem, setEditingItem] = useState<InventoryItemViewDTO | null>(null);
  const { collapsed, toggle: toggleGroup } = useCollapsedTypeGroups();
  const { mode: viewMode, setMode: setViewMode } = useViewMode("inventory");

  const queryClient = useQueryClient();

  useEffect(() => {
    const t = setTimeout(() => setName(nameInput.trim()), 300);
    return () => clearTimeout(t);
  }, [nameInput]);

  useEffect(() => {
    setPage(0);
  }, [name, colors, rarity, setCode, sortBy, sortDir]);

  const setsQuery = useQuery({
    queryKey: ["inventory-sets"],
    queryFn: () => apiClient.listInventorySets(),
  });

  const inventoryQuery = useQuery({
    queryKey: ["inventory", { name, colors, rarity, setCode, sortBy, sortDir, page }],
    queryFn: () =>
      apiClient.listInventory({
        name: name || undefined,
        colors: colors.length ? colors : undefined,
        rarity: rarity || undefined,
        setCode: setCode || undefined,
        sortBy,
        sortDir,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, quantity }: { id: string; quantity: number }) =>
      apiClient.updateInventoryItem(id, { quantity }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
      queryClient.invalidateQueries({ queryKey: ["inventory-value"] });
    },
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => apiClient.removeInventoryItem(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
      queryClient.invalidateQueries({ queryKey: ["inventory-value"] });
      queryClient.invalidateQueries({ queryKey: ["inventory-sets"] });
    },
  });

  const changeEditionMutation = useMutation({
    mutationFn: ({ id, cardId }: { id: string; cardId: string }) =>
      apiClient.updateInventoryItem(id, { cardId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
      queryClient.invalidateQueries({ queryKey: ["inventory-value"] });
      setEditingItem(null);
    },
  });

  function toggleColor(color: ManaColor) {
    setColors((prev) => (prev.includes(color) ? prev.filter((c) => c !== color) : [...prev, color]));
  }

  const groups = useMemo(() => {
    const items = inventoryQuery.data?.items ?? [];
    const byType = new Map<string, InventoryItemViewDTO[]>();
    for (const item of items) {
      const label = primaryTypeLabel(item.card?.typeLine);
      if (!byType.has(label)) byType.set(label, []);
      byType.get(label)!.push(item);
    }
    return TYPE_GROUP_ORDER.filter((label) => byType.has(label)).map((label) => ({
      label,
      items: byType.get(label)!,
    }));
  }, [inventoryQuery.data]);

  const total = inventoryQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const flatIds = useMemo(() => groups.flatMap((g) => g.items.map((i) => i.cardId)), [groups]);
  const listNavState: CardListNavState = { ids: flatIds, backTo: "/", backLabel: "al inventario" };

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <h1>Inventario</h1>
        <ViewModeToggle mode={viewMode} onChange={setViewMode} />
      </div>

      <div className="filters-bar">
        <div className="field">
          <label htmlFor="name">Buscar por nombre</label>
          <input
            id="name"
            placeholder="p.ej. Krenko"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
          />
        </div>

        <div className="field">
          <label>Colores</label>
          <div className="color-pips" style={{ gap: 6 }}>
            {MANA_COLORS.map((color) => (
              <label key={color} style={{ display: "flex", alignItems: "center", gap: 3, cursor: "pointer" }}>
                <input type="checkbox" checked={colors.includes(color)} onChange={() => toggleColor(color)} />
                {color}
              </label>
            ))}
          </div>
        </div>

        <div className="field">
          <label htmlFor="rarity">Rareza</label>
          <select id="rarity" value={rarity} onChange={(e) => setRarity(e.target.value)}>
            <option value="">Todas</option>
            {RARITIES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label>Expansión</label>
          <SetFilterDropdown sets={setsQuery.data?.sets ?? []} value={setCode} onChange={setSetCode} />
        </div>

        <div className="field">
          <label htmlFor="sortBy">Ordenar por</label>
          <select id="sortBy" value={sortBy} onChange={(e) => setSortBy(e.target.value as InventorySortField)}>
            <option value="createdAt">Agregado recientemente</option>
            <option value="name">Nombre</option>
            <option value="color">Color</option>
            <option value="rarity">Rareza</option>
            <option value="setCode">Expansión</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="sortDir">Dirección</label>
          <select id="sortDir" value={sortDir} onChange={(e) => setSortDir(e.target.value as SortDirection)}>
            <option value="asc">Ascendente</option>
            <option value="desc">Descendente</option>
          </select>
        </div>
      </div>

      {inventoryQuery.isLoading && <LoadingState label="Cargando inventario…" />}
      {inventoryQuery.isError && <ErrorState message="No se pudo cargar el inventario." />}

      {inventoryQuery.data && inventoryQuery.data.items.length === 0 && (
        <p className="state-message">
          {name || colors.length || rarity || setCode
            ? "No hay cartas que coincidan con estos filtros."
            : (
              <>
                Todavía no hay cartas en el inventario. <Link to="/add">Añade la primera</Link>.
              </>
            )}
        </p>
      )}

      {inventoryQuery.data && inventoryQuery.data.items.length > 0 && viewMode === "grid" && (
        <div>
          {groups.map((group) => {
            const isCollapsed = collapsed.has(group.label);
            return (
              <div key={group.label} style={{ marginBottom: "1rem" }}>
                <button
                  type="button"
                  className="type-group-header__btn"
                  style={{ padding: "0.4rem 0" }}
                  onClick={() => toggleGroup(group.label)}
                >
                  <span className={`type-group-header__chevron${isCollapsed ? " collapsed" : ""}`}>▾</span>
                  {group.label} · {group.items.length}
                </button>
                {!isCollapsed && (
                  <div className="card-grid">
                    {group.items.map((view) => (
                      <CardGridItem
                        key={view.id}
                        to={`/cards/${view.cardId}`}
                        state={listNavState}
                        image={view.card?.images.small}
                        previewImage={view.card?.images.normal}
                        name={view.card?.name ?? "—"}
                        colors={view.card?.colors ?? []}
                        foil={view.foil}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {inventoryQuery.data && inventoryQuery.data.items.length > 0 && viewMode === "list" && (
        <div className="card-surface">
          <table className="inventory-table">
            <thead>
              <tr>
                <th>Carta</th>
                <th>Expansión</th>
                <th>Rareza</th>
                <th>Color</th>
                <th>Cantidad</th>
                <th>Precio unit.</th>
                <th>Subtotal</th>
                <th></th>
              </tr>
            </thead>
            {groups.map((group) => {
              const isCollapsed = collapsed.has(group.label);
              return (
              <tbody key={group.label}>
                <tr className="type-group-header">
                  <td colSpan={COLUMN_COUNT}>
                    <button type="button" className="type-group-header__btn" onClick={() => toggleGroup(group.label)}>
                      <span className={`type-group-header__chevron${isCollapsed ? " collapsed" : ""}`}>▾</span>
                      {group.label} · {group.items.length}
                    </button>
                  </td>
                </tr>
                {!isCollapsed && group.items.map((view) => {
                  const unitPrice = view.foil ? view.latestPrice?.eurFoil : view.latestPrice?.eur;
                  const subtotal = unitPrice !== null && unitPrice !== undefined ? unitPrice * view.quantity : null;
                  return (
                    <tr key={view.id}>
                      <td className="cell-primary">
                        <Link
                          to={`/cards/${view.cardId}`}
                          state={listNavState}
                          className="card-row"
                          style={{ textDecoration: "none", color: "inherit" }}
                        >
                          {view.card && (
                            <CardThumb
                              src={view.card.images.small}
                              previewSrc={view.card.images.normal}
                              alt={view.card.name}
                              foil={view.foil}
                            />
                          )}
                          <div>
                            <div className="card-name">{view.card?.name ?? "—"}</div>
                          </div>
                        </Link>
                      </td>
                      <td className="card-meta" data-label="Expansión">
                        {view.card && (
                          <>
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                              <SetIcon setCode={view.card.setCode} title={view.card.setName} />
                              {view.card.setCode.toUpperCase()}
                            </span>{" "}
                            <button type="button" className="edition-link" onClick={() => setEditingItem(view)}>
                              editar
                            </button>
                          </>
                        )}
                      </td>
                      <td data-label="Rareza">{view.card && <RarityBadge rarity={view.card.rarity} />}</td>
                      <td data-label="Color">{view.card && <ColorPips colors={view.card.colors} />}</td>
                      <td data-label="Cantidad">
                        <div className="qty-controls">
                          <button
                            type="button"
                            disabled={view.quantity <= 1}
                            onClick={() => updateMutation.mutate({ id: view.id, quantity: view.quantity - 1 })}
                          >
                            −
                          </button>
                          {view.quantity}
                          <button
                            type="button"
                            onClick={() => updateMutation.mutate({ id: view.id, quantity: view.quantity + 1 })}
                          >
                            +
                          </button>
                        </div>
                      </td>
                      <td data-label="Precio unit.">{formatEur(unitPrice)}</td>
                      <td data-label="Subtotal">{formatEur(subtotal)}</td>
                      <td className="cell-actions">
                        <button
                          type="button"
                          className="btn btn-danger"
                          onClick={() => {
                            if (confirm(`¿Eliminar ${view.card?.name ?? "esta carta"} del inventario?`)) {
                              removeMutation.mutate(view.id);
                            }
                          }}
                        >
                          Eliminar
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              );
            })}
          </table>
        </div>
      )}

      {total > PAGE_SIZE && (
        <div className="pagination-bar">
          <button type="button" className="btn btn-secondary" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
            ← Anterior
          </button>
          <span>
            Página {page + 1} de {totalPages} · {total} cartas
          </span>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={page + 1 >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Siguiente →
          </button>
          <form
            className="pagination-jump"
            onSubmit={(e) => {
              e.preventDefault();
              const n = Number(pageJump);
              if (Number.isInteger(n) && n >= 1 && n <= totalPages) setPage(n - 1);
              setPageJump("");
            }}
          >
            <label htmlFor="pageJump" className="card-meta">
              Ir a
            </label>
            <input
              id="pageJump"
              type="number"
              min={1}
              max={totalPages}
              placeholder={String(page + 1)}
              value={pageJump}
              onChange={(e) => setPageJump(e.target.value)}
            />
            <button type="submit" className="btn btn-secondary">
              Ir
            </button>
          </form>
        </div>
      )}

      {editingItem && editingItem.card && (
        <Modal title={`Elegir edición de ${editingItem.card.name}`} onClose={() => setEditingItem(null)}>
          <PrintingPicker
            name={editingItem.card.name}
            currentCardId={editingItem.cardId}
            onSelect={(printing) => changeEditionMutation.mutate({ id: editingItem.id, cardId: printing.card.id })}
          />
          {changeEditionMutation.isError && <ErrorState message="No se pudo cambiar la edición." />}
        </Modal>
      )}
    </div>
  );
}
