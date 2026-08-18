import type { CardDTO } from "../lib/api";
import { Modal } from "./Modal";

/** "No tienes esta carta — ¿la añadimos a tu colección o a la lista de buscados?" */
export function OwnershipPrompt({
  card,
  busy,
  onAddToCollection,
  onAddToWishlist,
  onClose,
}: {
  card: CardDTO;
  busy: boolean;
  onAddToCollection: () => void;
  onAddToWishlist: () => void;
  onClose: () => void;
}) {
  return (
    <Modal title={`No tienes ${card.name} en tu colección`} onClose={onClose}>
      <p className="card-meta">
        Para poder añadirla al mazo, primero decide qué hacer con ella: puedes sumarla ya a tu colección, o
        dejarla anotada en la lista de buscados como una carta pendiente de conseguir.
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
        <button type="button" className="btn" disabled={busy} onClick={onAddToCollection}>
          Añadir a mi colección
        </button>
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={onAddToWishlist}>
          Añadir a la lista de buscados
        </button>
      </div>
    </Modal>
  );
}
