/** Icono oficial de la expansión, alojado en el CDN público de Scryfall. */
export function setIconUrl(setCode: string): string {
  return `https://svgs.scryfall.io/sets/${setCode.toLowerCase()}.svg`;
}
