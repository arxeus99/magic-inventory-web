/**
 * Se pasa como `state` al navegar a /cards/:id desde una lista (inventario, un
 * mazo, buscados), para que la ficha de carta sepa por qué cartas puede navegar
 * con swipe/flechas — y a dónde volver. Sin este estado (enlace directo,
 * recarga de página) la ficha simplemente no muestra navegación entre cartas.
 */
export interface CardListNavState {
  ids: string[];
  backTo: string;
  backLabel: string;
}
