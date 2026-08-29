import { useRef, useState } from "react";
import { createPortal } from "react-dom";

const PREVIEW_WIDTH = 260;
const PREVIEW_HEIGHT = 363; // proporción real de una carta de Magic (63:88mm)
const GAP = 10;
const MARGIN = 12;

/**
 * Solo el nombre de la carta (para listas compactas donde no hay sitio para la
 * miniatura), que al pasar el ratón por encima muestra la imagen grande al lado —
 * mismo mecanismo de posicionamiento/portal que CardThumb, pero sin renderizar
 * ningún <img> pequeño en la fila.
 */
export function HoverCardName({ name, previewSrc }: { name: string; previewSrc: string | undefined }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  function handleEnter() {
    if (!previewSrc) return;
    if (!window.matchMedia("(hover: hover)").matches) return;

    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;

    const showOnRight = rect.right + GAP + PREVIEW_WIDTH <= window.innerWidth - MARGIN;
    const left = showOnRight ? rect.right + GAP : Math.max(MARGIN, rect.left - GAP - PREVIEW_WIDTH);
    const top = Math.min(Math.max(MARGIN, rect.top), window.innerHeight - PREVIEW_HEIGHT - MARGIN);

    setPos({ top, left });
  }

  return (
    <>
      <span
        ref={ref}
        className="deck-list-item__name"
        title={name}
        onMouseEnter={handleEnter}
        onMouseLeave={() => setPos(null)}
      >
        {name}
      </span>
      {pos &&
        previewSrc &&
        createPortal(
          <div className="card-hover-preview" style={{ top: pos.top, left: pos.left }}>
            <img src={previewSrc} alt={name} />
          </div>,
          document.body,
        )}
    </>
  );
}
