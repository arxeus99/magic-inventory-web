import { useRef, useState } from "react";
import { createPortal } from "react-dom";

const PREVIEW_WIDTH = 260;
const PREVIEW_HEIGHT = 363; // proporción real de una carta de Magic (63:88mm)
const GAP = 10;
const MARGIN = 12;

/**
 * Miniatura de carta que, al pasar el ratón por encima, muestra la imagen grande
 * al lado para poder leerla. El preview se renderiza con un portal directo a
 * document.body: position:fixed por sí solo no basta, porque cualquier ancestro
 * con backdrop-filter/transform/filter (p.ej. el overlay de un Modal) crea su
 * propio "containing block" y recorta el elemento fixed igualmente. El portal
 * lo saca de ese árbol por completo.
 */
export function CardThumb({
  src,
  alt,
  previewSrc,
  className = "card-thumb",
  foil = false,
}: {
  src: string | undefined;
  alt: string;
  previewSrc?: string;
  className?: string;
  foil?: boolean;
}) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  if (!src) return null;

  function handleEnter() {
    // En pantallas táctiles no hay "hover" real — algunos navegadores simulan un
    // primer toque como mouseenter, y sin mouseleave real el preview se quedaría
    // pegado en pantalla. Lo desactivamos ahí; en móvil ya se puede tocar la carta
    // para ir al detalle, que muestra la imagen grande igual.
    if (!window.matchMedia("(hover: hover)").matches) return;

    const rect = imgRef.current?.getBoundingClientRect();
    if (!rect) return;

    const showOnRight = rect.right + GAP + PREVIEW_WIDTH <= window.innerWidth - MARGIN;
    const left = showOnRight ? rect.right + GAP : Math.max(MARGIN, rect.left - GAP - PREVIEW_WIDTH);
    const top = Math.min(Math.max(MARGIN, rect.top), window.innerHeight - PREVIEW_HEIGHT - MARGIN);

    setPos({ top, left });
  }

  return (
    <>
      <span className="card-thumb-wrap">
        <img
          ref={imgRef}
          className={className}
          src={src}
          alt={alt}
          onMouseEnter={handleEnter}
          onMouseLeave={() => setPos(null)}
        />
        {foil && (
          <span className="card-thumb-foil-badge" title="Foil">
            ★
          </span>
        )}
      </span>
      {pos &&
        createPortal(
          <div className="card-hover-preview" style={{ top: pos.top, left: pos.left }}>
            <img src={previewSrc ?? src} alt={alt} />
          </div>,
          document.body,
        )}
    </>
  );
}
