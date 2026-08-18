import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { CardThumb } from "../components/CardThumb";
import { ColorPips } from "../components/ColorPips";
import { ErrorState, LoadingState } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import { PrintingPicker } from "../components/PrintingPicker";
import { RarityBadge } from "../components/RarityBadge";
import { SetIcon } from "../components/SetIcon";
import { apiClient } from "../lib/apiClient";
import type { InventoryItemViewDTO, InventorySortField, ManaColor, SortDirection } from "../lib/api";
import { MANA_COLORS, RARITIES } from "../lib/api";
import { formatUsd } from "../lib/format";

export function InventoryPage() {
  const [colors, setColors] = useState<ManaColor[]>([]);
  const [rarity, setRarity] = useState("");
  const [setCode, setSetCode] = useState("");
  const [sortBy, setSortBy] = useState<InventorySortField>("createdAt");
  const [sortDir, setSortDir] = useState<SortDirection>("desc");
  const [editingItem, setEditingItem] = useState<InventoryItemViewDTO | null>(null);

  const queryClient = useQueryClient();

  const inventoryQuery = useQuery({
    queryKey: ["inventory", { colors, rarity, setCode, sortBy, sortDir }],
    queryFn: () =>
      apiClient.listInventory({
        colors: colors.length ? colors : undefined,
        rarity: rarity || undefined,
        setCode: setCode || undefined,
        sortBy,
        sortDir,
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

  return (
    <div>
      <div className="filters-bar">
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
          <label htmlFor="setCode">Expansión</label>
          <input
            id="setCode"
            placeholder="p.ej. lea"
            value={setCode}
            onChange={(e) => setSetCode(e.target.value)}
          />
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
          Todavía no hay cartas en el inventario. <Link to="/add">Añade la primera</Link>.
        </p>
      )}

      {inventoryQuery.data && inventoryQuery.data.items.length > 0 && (
        <div className="card-surface">
          <table className="inventory-table">
            <thead>
              <tr>
                <th>Carta</th>
                <th>Expansión</th>
                <th>Rareza</th>
                <th>Color</th>
                <th>Cantidad</th>
                <th>Foil</th>
                <th>Condición</th>
                <th>Precio unit.</th>
                <th>Subtotal</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {inventoryQuery.data.items.map((view) => {
                const unitPrice = view.foil ? view.latestPrice?.usdFoil : view.latestPrice?.usd;
                const subtotal = unitPrice !== null && unitPrice !== undefined ? unitPrice * view.quantity : null;
                return (
                  <tr key={view.id}>
                    <td className="cell-primary">
                      <Link to={`/cards/${view.cardId}`} className="card-row" style={{ textDecoration: "none", color: "inherit" }}>
                        {view.card && (
                          <CardThumb src={view.card.images.small} previewSrc={view.card.images.normal} alt={view.card.name} />
                        )}
                        <div>
                          <div className="card-name">{view.card?.name ?? "—"}</div>
                          <div className="card-meta">{view.card?.typeLine}</div>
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
                    <td data-label="Foil">{view.foil ? "✨" : "—"}</td>
                    <td data-label="Condición">{view.condition}</td>
                    <td data-label="Precio unit.">{formatUsd(unitPrice)}</td>
                    <td data-label="Subtotal">{formatUsd(subtotal)}</td>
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
          </table>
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
