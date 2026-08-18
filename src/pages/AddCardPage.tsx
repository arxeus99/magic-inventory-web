import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { CameraCapture, type CameraRecognition } from "../components/CameraCapture";
import { CardThumb } from "../components/CardThumb";
import { ColorPips } from "../components/ColorPips";
import { ErrorState } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import { PrintingPicker } from "../components/PrintingPicker";
import { RarityBadge } from "../components/RarityBadge";
import { SetIcon } from "../components/SetIcon";
import { apiClient } from "../lib/apiClient";
import type { CardCondition, IdentifyCandidateDTO, PriceSnapshotDTO, CardDTO } from "../lib/api";
import { CARD_CONDITIONS } from "../lib/api";
import { formatUsd } from "../lib/format";

type InputMode = "text" | "camera";

export function AddCardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [inputMode, setInputMode] = useState<InputMode>("text");
  const [ocrText, setOcrText] = useState("");
  const [setCodeHint, setSetCodeHint] = useState("");
  const [candidates, setCandidates] = useState<IdentifyCandidateDTO[]>([]);
  const [searched, setSearched] = useState(false);

  const [chosenCard, setChosenCard] = useState<CardDTO | null>(null);
  const [chosenPrice, setChosenPrice] = useState<PriceSnapshotDTO | null>(null);
  const [pickingEdition, setPickingEdition] = useState(false);

  const [quantity, setQuantity] = useState(1);
  const [foil, setFoil] = useState(false);
  const [condition, setCondition] = useState<CardCondition>("NM");
  const [language, setLanguage] = useState("en");
  const [notes, setNotes] = useState("");
  const [acquiredPriceUsd, setAcquiredPriceUsd] = useState("");

  const identifyMutation = useMutation({
    mutationFn: (text: string) =>
      apiClient.identifyCard({ ocrText: text, setCodeHint: setCodeHint.trim() || undefined }),
    onSuccess: (result) => {
      setCandidates(result.candidates);
      setSearched(true);
      setChosenCard(null);
      setChosenPrice(null);
    },
  });

  const addMutation = useMutation({
    mutationFn: () =>
      apiClient.addInventoryItem({
        cardId: chosenCard!.id,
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

  function handleIdentifySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!ocrText.trim()) return;
    identifyMutation.mutate(ocrText.trim());
  }

  function handleCameraRecognized(result: CameraRecognition) {
    // Solo rellenamos los campos — el usuario revisa/corrige y confirma con "Identificar".
    setOcrText(result.name);
    if (result.setCode) setSetCodeHint(result.setCode);
  }

  function selectCandidate(candidate: IdentifyCandidateDTO) {
    setChosenCard(candidate.card);
    setChosenPrice(candidate.latestPrice);
  }

  return (
    <div>
      <h1>Agregar carta</h1>
      <p className="card-meta">
        Escribe el nombre de la carta, o usa la cámara para leerlo directamente de la carta física.
      </p>

      <div className="input-mode-tabs">
        <button
          type="button"
          className={inputMode === "text" ? "active" : ""}
          onClick={() => setInputMode("text")}
        >
          ✏️ Escribir
        </button>
        <button
          type="button"
          className={inputMode === "camera" ? "active" : ""}
          onClick={() => setInputMode("camera")}
        >
          📷 Cámara
        </button>
      </div>

      {inputMode === "camera" && <CameraCapture onRecognized={handleCameraRecognized} />}

      <form className="identify-form" onSubmit={handleIdentifySubmit}>
        <input
          placeholder="p.ej. Lightning Bolt"
          value={ocrText}
          onChange={(e) => setOcrText(e.target.value)}
        />
        <input
          className="set-hint-input"
          placeholder="Set (opc.)"
          title="Código de expansión, opcional — p.ej. LEA, ELD"
          value={setCodeHint}
          onChange={(e) => setSetCodeHint(e.target.value)}
        />
        <button className="btn" type="submit" disabled={identifyMutation.isPending}>
          {identifyMutation.isPending ? "Buscando…" : "Identificar"}
        </button>
      </form>
      {setCodeHint && (
        <p className="card-meta" style={{ marginTop: -6, marginBottom: 12 }}>
          Código de expansión detectado/indicado: <strong>{setCodeHint.toUpperCase()}</strong> (puedes borrarlo
          si no es correcto).
        </p>
      )}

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
              className={`candidate-card${chosenCard?.id === candidate.card.id ? " selected" : ""}`}
              onClick={() => selectCandidate(candidate)}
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

      {chosenCard && (
        <>
          <div className="card-surface" style={{ padding: "0.9rem", marginTop: "1.25rem" }}>
            <div className="candidate-card" style={{ border: "none", cursor: "default", padding: 0 }}>
              <CardThumb src={chosenCard.images.small} previewSrc={chosenCard.images.normal} alt={chosenCard.name} />
              <div>
                <div className="card-name">{chosenCard.name}</div>
                <div className="card-meta" style={{ display: "flex", alignItems: "center", gap: 5 }}>
                  <SetIcon setCode={chosenCard.setCode} title={chosenCard.setName} />
                  {chosenCard.setName} ({chosenCard.setCode.toUpperCase()}) · {formatUsd(chosenPrice?.usd)}
                </div>
              </div>
              <button
                type="button"
                className="edition-link"
                style={{ marginLeft: "auto" }}
                onClick={() => setPickingEdition(true)}
              >
                Cambiar edición
              </button>
            </div>
          </div>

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
              <select
                id="condition"
                value={condition}
                onChange={(e) => setCondition(e.target.value as CardCondition)}
              >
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
                {addMutation.isPending ? "Agregando…" : `Agregar ${chosenCard.name} al inventario`}
              </button>
            </div>

            {addMutation.isError && <ErrorState message="No se pudo agregar la carta al inventario." />}
          </form>
        </>
      )}

      {pickingEdition && chosenCard && (
        <Modal title={`Elegir edición de ${chosenCard.name}`} onClose={() => setPickingEdition(false)}>
          <PrintingPicker
            name={chosenCard.name}
            currentCardId={chosenCard.id}
            onSelect={(printing) => {
              setChosenCard(printing.card);
              setChosenPrice(printing.latestPrice);
              setPickingEdition(false);
            }}
          />
        </Modal>
      )}
    </div>
  );
}
