import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ColorPips } from "../components/ColorPips";
import { ErrorState } from "../components/LoadingState";
import { RarityBadge } from "../components/RarityBadge";
import { apiClient } from "../lib/apiClient";
import type { CardCondition, IdentifyCandidateDTO } from "../lib/api";
import { CARD_CONDITIONS } from "../lib/api";
import { formatUsd } from "../lib/format";

export function AddCardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [ocrText, setOcrText] = useState("");
  const [candidates, setCandidates] = useState<IdentifyCandidateDTO[]>([]);
  const [selected, setSelected] = useState<IdentifyCandidateDTO | null>(null);
  const [searched, setSearched] = useState(false);

  const [quantity, setQuantity] = useState(1);
  const [foil, setFoil] = useState(false);
  const [condition, setCondition] = useState<CardCondition>("NM");
  const [language, setLanguage] = useState("en");
  const [notes, setNotes] = useState("");
  const [acquiredPriceUsd, setAcquiredPriceUsd] = useState("");

  const identifyMutation = useMutation({
    mutationFn: (text: string) => apiClient.identifyCard({ ocrText: text }),
    onSuccess: (result) => {
      setCandidates(result.candidates);
      setSearched(true);
      setSelected(null);
    },
  });

  const addMutation = useMutation({
    mutationFn: () =>
      apiClient.addInventoryItem({
        cardId: selected!.card.id,
        quantity,
        foil,
        condition,
        language,
        notes: notes || undefined,
        acquiredPriceUsd: acquiredPriceUsd ? Number(acquiredPriceUsd) : undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
      queryClient.invalidateQueries({ queryKey: ["inventory-value"] });
      navigate("/");
    },
  });

  function handleIdentify(e: React.FormEvent) {
    e.preventDefault();
    if (!ocrText.trim()) return;
    identifyMutation.mutate(ocrText.trim());
  }

  return (
    <div>
      <h1>Agregar carta</h1>
      <p className="card-meta">
        Escribí el nombre de la carta (o lo que pudiste leer de ella). Más adelante esto lo va a completar
        automáticamente la cámara del celular vía OCR — el endpoint de identificación es el mismo.
      </p>

      <form className="identify-form" onSubmit={handleIdentify}>
        <input
          placeholder="p.ej. Lightning Bolt"
          value={ocrText}
          onChange={(e) => setOcrText(e.target.value)}
        />
        <button className="btn" type="submit" disabled={identifyMutation.isPending}>
          {identifyMutation.isPending ? "Buscando…" : "Identificar"}
        </button>
      </form>

      {identifyMutation.isError && <ErrorState message="No se pudo identificar la carta." />}

      {searched && candidates.length === 0 && !identifyMutation.isPending && (
        <p className="state-message">No encontramos ninguna carta parecida a "{ocrText}".</p>
      )}

      {candidates.length > 0 && (
        <div className="candidate-list">
          {candidates.map((candidate) => (
            <button
              key={candidate.card.id}
              type="button"
              className={`candidate-card${selected?.card.id === candidate.card.id ? " selected" : ""}`}
              onClick={() => setSelected(candidate)}
            >
              {candidate.card.images.small && (
                <img className="card-thumb" src={candidate.card.images.small} alt={candidate.card.name} />
              )}
              <div>
                <div className="card-name">{candidate.card.name}</div>
                <div className="card-meta">
                  {candidate.card.setName} ({candidate.card.setCode.toUpperCase()})
                </div>
                <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 4 }}>
                  <RarityBadge rarity={candidate.card.rarity} />
                  <ColorPips colors={candidate.card.colors} />
                  <span className="card-meta">{formatUsd(candidate.latestPrice?.usd)}</span>
                </div>
              </div>
              <span className="confidence-badge">{Math.round(candidate.confidence * 100)}% similar</span>
            </button>
          ))}
        </div>
      )}

      {selected && (
        <form
          className="add-form"
          onSubmit={(e) => {
            e.preventDefault();
            addMutation.mutate();
          }}
        >
          <div className="field">
            <label htmlFor="quantity">Cantidad</label>
            <input
              id="quantity"
              type="number"
              min={1}
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
            />
          </div>

          <div className="field">
            <label htmlFor="condition">Condición</label>
            <select id="condition" value={condition} onChange={(e) => setCondition(e.target.value as CardCondition)}>
              {CARD_CONDITIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="language">Idioma</label>
            <input id="language" value={language} onChange={(e) => setLanguage(e.target.value)} />
          </div>

          <div className="field">
            <label htmlFor="acquiredPrice">Precio pagado (USD, opcional)</label>
            <input
              id="acquiredPrice"
              type="number"
              step="0.01"
              min={0}
              value={acquiredPriceUsd}
              onChange={(e) => setAcquiredPriceUsd(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="foil">Foil</label>
            <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <input id="foil" type="checkbox" checked={foil} onChange={(e) => setFoil(e.target.checked)} />
              Es foil
            </label>
          </div>

          <div className="field field--full">
            <label htmlFor="notes">Notas</label>
            <textarea id="notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          <div className="field field--full">
            <button className="btn" type="submit" disabled={addMutation.isPending}>
              {addMutation.isPending ? "Agregando…" : `Agregar ${selected.card.name} al inventario`}
            </button>
          </div>

          {addMutation.isError && <ErrorState message="No se pudo agregar la carta al inventario." />}
        </form>
      )}
    </div>
  );
}
