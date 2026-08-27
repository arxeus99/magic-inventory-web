import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { CardGridItem } from "../components/CardGridItem";
import { CardIdentifySearch } from "../components/CardIdentifySearch";
import { CardThumb } from "../components/CardThumb";
import { ColorPips } from "../components/ColorPips";
import { ErrorState, LoadingState } from "../components/LoadingState";
import { RarityBadge } from "../components/RarityBadge";
import { SetIcon } from "../components/SetIcon";
import { ViewModeToggle } from "../components/ViewModeToggle";
import type { CardDTO } from "../lib/api";
import { apiClient } from "../lib/apiClient";
import type { CardListNavState } from "../lib/cardListNav";
import { formatEur } from "../lib/format";
import { useViewMode } from "../lib/useViewMode";

export function WishlistPage() {
  const queryClient = useQueryClient();
  const { mode: viewMode, setMode: setViewMode } = useViewMode("wishlist");

  const wishlistQuery = useQuery({ queryKey: ["wishlist"], queryFn: () => apiClient.listWishlist() });

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ["wishlist"] });
  }

  const addMutation = useMutation({
    mutationFn: (card: CardDTO) => apiClient.addWishlistItem({ cardId: card.id }),
    onSuccess: invalidate,
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, quantity }: { id: string; quantity: number }) =>
      apiClient.updateWishlistItem(id, { quantity }),
    onSuccess: invalidate,
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => apiClient.removeWishlistItem(id),
    onSuccess: invalidate,
  });

  const moveMutation = useMutation({
    mutationFn: (id: string) => apiClient.moveWishlistItemToInventory(id),
    onSuccess: () => {
      invalidate();
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
      queryClient.invalidateQueries({ queryKey: ["inventory-value"] });
    },
  });

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <h1>Buscados</h1>
        <ViewModeToggle mode={viewMode} onChange={setViewMode} />
      </div>
      <p className="card-meta">Cartas que quieres tener pero todavía no están en tu colección.</p>

      <CardIdentifySearch placeholder="Añadir carta a buscados" onSelect={(c) => addMutation.mutate(c)} />
      {addMutation.isError && <ErrorState message="No se pudo añadir la carta a buscados." />}

      {wishlistQuery.isLoading && <LoadingState label="Cargando…" />}
      {wishlistQuery.isError && <ErrorState message="No se pudo cargar la lista de buscados." />}

      {wishlistQuery.data && wishlistQuery.data.items.length === 0 && (
        <p className="state-message">Todavía no hay ninguna carta en la lista de buscados.</p>
      )}

      {wishlistQuery.data && wishlistQuery.data.items.length > 0 && (() => {
        const listNavState: CardListNavState = {
          ids: wishlistQuery.data.items.map((view) => view.cardId),
          backTo: "/wishlist",
          backLabel: "a buscados",
        };
        if (viewMode === "grid") {
          return (
            <div className="card-grid" style={{ marginTop: "1.25rem" }}>
              {wishlistQuery.data.items.map((view) => (
                <CardGridItem
                  key={view.id}
                  to={`/cards/${view.cardId}`}
                  state={listNavState}
                  image={view.card?.images.small}
                  previewImage={view.card?.images.normal}
                  name={view.card?.name ?? "—"}
                  colors={view.card?.colors ?? []}
                />
              ))}
            </div>
          );
        }
        return (
        <div className="card-surface" style={{ marginTop: "1.25rem" }}>
          <table className="inventory-table">
            <thead>
              <tr>
                <th>Carta</th>
                <th>Expansión</th>
                <th>Rareza</th>
                <th>Color</th>
                <th>Cantidad</th>
                <th>Precio</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {wishlistQuery.data.items.map((view) => (
                <tr key={view.id}>
                  <td className="cell-primary">
                    <Link
                      to={`/cards/${view.cardId}`}
                      state={listNavState}
                      className="card-row"
                      style={{ textDecoration: "none", color: "inherit" }}
                    >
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
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <SetIcon setCode={view.card.setCode} title={view.card.setName} />
                        {view.card.setCode.toUpperCase()}
                      </span>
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
                  <td data-label="Precio">{formatEur(view.latestPrice?.eur)}</td>
                  <td className="cell-actions">
                    <span className="actions-group">
                      <button type="button" className="btn btn-secondary" onClick={() => moveMutation.mutate(view.id)}>
                        Ya la tengo
                      </button>
                      <button type="button" className="btn btn-danger" onClick={() => removeMutation.mutate(view.id)}>
                        Quitar
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        );
      })()}
    </div>
  );
}
