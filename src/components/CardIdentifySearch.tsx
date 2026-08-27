import { useEffect, useRef, useState } from "react";
import type { CardDTO } from "../lib/api";
import { useCardAutocomplete } from "../lib/useCardAutocomplete";
import { CardThumb } from "./CardThumb";
import { ColorPips } from "./ColorPips";
import { SetIcon } from "./SetIcon";

/**
 * Buscador de carta por nombre reutilizable: autocompleta en vivo mientras se
 * escribe (en inglés o en cualquier otro idioma, p.ej. español — ver
 * CardCatalogService.searchAndCache en el backend), y al pasar el ratón por una
 * sugerencia muestra la imagen grande (CardThumb ya trae ese hover-preview).
 */
export function CardIdentifySearch({
  placeholder = "Nombre de la carta",
  onSelect,
}: {
  placeholder?: string;
  onSelect: (card: CardDTO) => void;
}) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const { cards, isFetching, debouncedText, active } = useCardAutocomplete(text);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const showDropdown = open && active;

  function selectCard(card: CardDTO) {
    onSelect(card);
    setText("");
    setOpen(false);
  }

  return (
    <div className="card-autocomplete" ref={containerRef}>
      <input
        placeholder={placeholder}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
      />

      {showDropdown && (
        <div className="card-autocomplete__dropdown">
          {isFetching && cards.length === 0 && (
            <div className="card-meta" style={{ padding: "0.5rem" }}>
              Buscando…
            </div>
          )}
          {!isFetching && cards.length === 0 && (
            <div className="card-meta" style={{ padding: "0.5rem" }}>
              No encontramos ninguna carta parecida a "{debouncedText}".
            </div>
          )}
          {cards.map((card) => (
            <button
              key={card.id}
              type="button"
              className="card-autocomplete__item"
              onClick={() => selectCard(card)}
            >
              <CardThumb src={card.images.small} previewSrc={card.images.normal} alt={card.name} />
              <div style={{ minWidth: 0 }}>
                <div className="card-name">{card.name}</div>
                <div className="card-meta" style={{ display: "flex", alignItems: "center", gap: 5 }}>
                  <SetIcon setCode={card.setCode} title={card.setName} />
                  {card.setName} · <ColorPips colors={card.colors} />
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
