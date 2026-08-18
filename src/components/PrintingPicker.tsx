import { useQuery } from "@tanstack/react-query";
import { apiClient } from "../lib/apiClient";
import type { PrintingDTO } from "../lib/api";
import { formatUsd } from "../lib/format";
import { CardThumb } from "./CardThumb";
import { ErrorState, LoadingState } from "./LoadingState";
import { RarityBadge } from "./RarityBadge";
import { SetIcon } from "./SetIcon";

export function PrintingPicker({
  name,
  currentCardId,
  onSelect,
}: {
  name: string;
  currentCardId?: string;
  onSelect: (printing: PrintingDTO) => void;
}) {
  const printingsQuery = useQuery({
    queryKey: ["printings", name],
    queryFn: () => apiClient.listPrintings(name),
  });

  if (printingsQuery.isLoading) return <LoadingState label="Buscando ediciones…" />;
  if (printingsQuery.isError) return <ErrorState message="No se pudieron cargar las ediciones." />;

  const printings = printingsQuery.data?.printings ?? [];
  if (printings.length === 0) {
    return <p className="state-message">No encontramos otras ediciones de "{name}".</p>;
  }

  return (
    <div className="candidate-list printing-list">
      {printings.map((printing) => (
        <button
          key={printing.card.id}
          type="button"
          className={`candidate-card${printing.card.id === currentCardId ? " selected" : ""}`}
          onClick={() => onSelect(printing)}
        >
          <CardThumb
            src={printing.card.images.small}
            previewSrc={printing.card.images.normal}
            alt={printing.card.name}
          />
          <div>
            <div className="card-name" style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <SetIcon setCode={printing.card.setCode} title={printing.card.setName} />
              {printing.card.setName} ({printing.card.setCode.toUpperCase()})
            </div>
            <div className="card-meta">
              #{printing.card.collectorNumber} · {printing.card.lang}
            </div>
            <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 4 }}>
              <RarityBadge rarity={printing.card.rarity} />
              <span className="card-meta">{formatUsd(printing.latestPrice?.usd)}</span>
            </div>
          </div>
          {printing.card.id === currentCardId && <span className="confidence-badge">Actual</span>}
        </button>
      ))}
    </div>
  );
}
