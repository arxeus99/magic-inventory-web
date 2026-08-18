import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import type { IdentifyCandidateDTO } from "../lib/api";
import { apiClient } from "../lib/apiClient";
import { formatEur } from "../lib/format";
import { CardThumb } from "./CardThumb";
import { ColorPips } from "./ColorPips";
import { ErrorState } from "./LoadingState";
import { RarityBadge } from "./RarityBadge";
import { SetIcon } from "./SetIcon";

/** Buscador de carta por nombre reutilizable: escribe -> identifica -> elige un candidato. */
export function CardIdentifySearch({
  placeholder = "Nombre de la carta",
  onSelect,
}: {
  placeholder?: string;
  onSelect: (candidate: IdentifyCandidateDTO) => void;
}) {
  const [text, setText] = useState("");
  const [candidates, setCandidates] = useState<IdentifyCandidateDTO[]>([]);
  const [searched, setSearched] = useState(false);

  const identifyMutation = useMutation({
    mutationFn: (t: string) => apiClient.identifyCard({ ocrText: t }),
    onSuccess: (result) => {
      setCandidates(result.candidates);
      setSearched(true);
    },
  });

  return (
    <div>
      <form
        className="identify-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          identifyMutation.mutate(text.trim());
        }}
      >
        <input placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn" type="submit" disabled={identifyMutation.isPending}>
          {identifyMutation.isPending ? "Buscando…" : "Buscar"}
        </button>
      </form>

      {identifyMutation.isError && <ErrorState message="No se pudo buscar la carta." />}
      {searched && candidates.length === 0 && !identifyMutation.isPending && (
        <p className="state-message">No encontramos ninguna carta parecida a "{text}".</p>
      )}

      {candidates.length > 0 && (
        <div className="candidate-list">
          {candidates.map((candidate) => (
            <button
              key={candidate.card.id}
              type="button"
              className="candidate-card"
              onClick={() => {
                onSelect(candidate);
                setCandidates([]);
                setSearched(false);
                setText("");
              }}
            >
              <CardThumb
                src={candidate.card.images.small}
                previewSrc={candidate.card.images.normal}
                alt={candidate.card.name}
              />
              <div>
                <div className="card-name">{candidate.card.name}</div>
                <div className="card-meta" style={{ display: "flex", alignItems: "center", gap: 5 }}>
                  <SetIcon setCode={candidate.card.setCode} title={candidate.card.setName} />
                  {candidate.card.setName}
                </div>
                <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 4 }}>
                  <RarityBadge rarity={candidate.card.rarity} />
                  <ColorPips colors={candidate.card.colors} />
                  <span className="card-meta">{formatEur(candidate.latestPrice?.eur)}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
