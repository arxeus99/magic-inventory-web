export function RarityBadge({ rarity }: { rarity: string }) {
  const highlighted = rarity === "rare" || rarity === "mythic";
  return (
    <span className={`rarity-badge${highlighted ? ` rarity-badge--${rarity}` : ""}`}>{rarity}</span>
  );
}
