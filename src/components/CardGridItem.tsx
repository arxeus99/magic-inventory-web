import { Link } from "react-router-dom";
import { CardThumb } from "./CardThumb";
import { ColorPips } from "./ColorPips";

/**
 * Tarjeta compacta para la vista en cuadrícula: solo imagen, nombre y colores —
 * el resto de datos (precio, cantidad, set...) se reserva a la vista en lista.
 */
export function CardGridItem({
  to,
  state,
  image,
  previewImage,
  name,
  colors,
  foil = false,
}: {
  to: string;
  state?: unknown;
  image: string | undefined;
  previewImage?: string;
  name: string;
  colors: string[];
  foil?: boolean;
}) {
  return (
    <Link to={to} state={state} className="card-grid-item">
      <CardThumb src={image} previewSrc={previewImage} alt={name} className="card-thumb card-thumb--grid" foil={foil} />
      <span className="card-grid-item__name">{name}</span>
      <ColorPips colors={colors} />
    </Link>
  );
}
