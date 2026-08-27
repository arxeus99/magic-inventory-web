import type { CardDTO } from "./api";

const BASIC_LAND_COLORS: Record<string, string> = {
  Plains: "W",
  Island: "U",
  Swamp: "B",
  Mountain: "R",
  Forest: "G",
};

export interface ManaCost {
  generic: number;
  /** Cada grupo es un símbolo de color a pagar; sus opciones son los colores que valen para ese símbolo (más de uno si es híbrido). */
  coloredGroups: string[][];
}

/**
 * Interpreta un coste tipo "{2}{U}{U}" o "{W/U}{B/P}". Aproximado: ignora X (cuenta
 * como 0) y trata el maná de nieve como genérico.
 *
 * Algunas cartas tienen más de un coste propio (p.ej. una criatura con un hechizo
 * adjunto que se puede lanzar aparte, tipo "1{B} // {X}{B}{B}") — Scryfall los junta
 * en un solo string con " // ". No sabemos cuál de los dos se está pagando en cada
 * momento, así que en ese caso no comprobamos maná en absoluto (mejor no molestar
 * que bloquear una jugada válida por sumar ambos costes a la vez).
 */
export function parseManaCost(manaCost: string | null | undefined): ManaCost {
  const cost: ManaCost = { generic: 0, coloredGroups: [] };
  if (!manaCost) return cost;
  if (manaCost.includes("//")) return cost;
  const symbols = manaCost.match(/\{[^}]+\}/g) ?? [];
  for (const raw of symbols) {
    const inner = raw.slice(1, -1).toUpperCase();
    if (/^\d+$/.test(inner)) {
      cost.generic += Number(inner);
      continue;
    }
    if (inner === "X" || inner === "Y" || inner === "Z") continue;
    if (inner === "S") {
      cost.generic += 1;
      continue;
    }
    const parts = inner.split("/").filter((p) => p !== "P" && !/^\d+$/.test(p));
    const options = parts.filter((p) => "WUBRGC".includes(p));
    if (options.length > 0) {
      cost.coloredGroups.push(options);
    } else {
      cost.generic += 1;
    }
  }
  return cost;
}

/** Qué colores puede producir una tierra, a partir de sus tipos básicos y del texto de "Add ...". Aproximado. */
export function landProducedColors(card: CardDTO): string[] {
  const typeLine = card.typeLine ?? "";
  const colors = new Set<string>();
  for (const [name, color] of Object.entries(BASIC_LAND_COLORS)) {
    if (typeLine.includes(name)) colors.add(color);
  }
  const text = card.oracleText ?? "";
  const addClauses = text.match(/Add[^.]*\./gi) ?? [];
  for (const clause of addClauses) {
    if (/one mana of any color/i.test(clause)) {
      ["W", "U", "B", "R", "G"].forEach((c) => colors.add(c));
    }
    const symbols = clause.match(/\{[WUBRG]\}/g) ?? [];
    symbols.forEach((s) => colors.add(s.slice(1, -1)));
    if (/\{C\}/.test(clause)) colors.add("C");
  }
  if (colors.size === 0) colors.add("C");
  return [...colors];
}

/**
 * Intenta elegir qué tierras sin tocar usar para pagar un coste. Resuelve primero los
 * símbolos de color más restrictivos (para no gastar una tierra flexible en un símbolo
 * que solo ella podía pagar). Devuelve null si no hay maná suficiente.
 */
export function selectLandsForCost(
  cost: ManaCost,
  availableLands: { instanceId: string; colors: string[] }[],
): string[] | null {
  const pool = [...availableLands];
  const tapped: string[] = [];
  const groups = [...cost.coloredGroups].sort((a, b) => a.length - b.length);

  for (const group of groups) {
    const idx = pool.findIndex((land) => land.colors.some((c) => group.includes(c)));
    if (idx === -1) return null;
    tapped.push(pool[idx].instanceId);
    pool.splice(idx, 1);
  }

  if (pool.length < cost.generic) return null;
  for (let i = 0; i < cost.generic; i++) {
    tapped.push(pool[i].instanceId);
  }
  return tapped;
}

export function isFreeToPlay(cost: ManaCost): boolean {
  return cost.generic === 0 && cost.coloredGroups.length === 0;
}
