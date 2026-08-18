/** Agrupa cartas por su tipo principal — igual criterio que se usa para organizar un mazo físico. */
const TYPE_GROUPS = [
  { key: "Planeswalker", label: "Planeswalkers" },
  { key: "Battle", label: "Batallas" },
  { key: "Creature", label: "Criaturas" },
  { key: "Instant", label: "Instantáneos" },
  { key: "Sorcery", label: "Conjuros" },
  { key: "Artifact", label: "Artefactos" },
  { key: "Enchantment", label: "Encantamientos" },
  { key: "Land", label: "Tierras" },
] as const;

export const OTHER_TYPE_LABEL = "Otros";

export const TYPE_GROUP_ORDER = [...TYPE_GROUPS.map((g) => g.label), OTHER_TYPE_LABEL];

export function primaryTypeLabel(typeLine: string | null | undefined): string {
  if (!typeLine) return OTHER_TYPE_LABEL;
  for (const { key, label } of TYPE_GROUPS) {
    if (typeLine.includes(key)) return label;
  }
  return OTHER_TYPE_LABEL;
}
