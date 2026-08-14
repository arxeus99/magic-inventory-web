/**
 * Tipos compartidos entre la API (apps/api), la web (apps/web) y la futura app
 * React Native. Reflejan exactamente el JSON que devuelve la API sobre HTTP
 * (las fechas viajan como strings ISO, no como `Date`).
 */

export const RARITIES = ["common", "uncommon", "rare", "special", "mythic", "bonus"] as const;
export type Rarity = (typeof RARITIES)[number];

export const MANA_COLORS = ["W", "U", "B", "R", "G"] as const;
export type ManaColor = (typeof MANA_COLORS)[number];

export const CARD_CONDITIONS = ["NM", "LP", "MP", "HP", "DAMAGED"] as const;
export type CardCondition = (typeof CARD_CONDITIONS)[number];

export interface CardImagesDTO {
  small?: string;
  normal?: string;
  artCrop?: string;
}

export interface CardDTO {
  id: string;
  oracleId: string;
  name: string;
  setCode: string;
  setName: string;
  collectorNumber: string;
  rarity: Rarity;
  colors: string[];
  colorIdentity: string[];
  manaCost: string | null;
  cmc: number;
  typeLine: string;
  oracleText: string | null;
  images: CardImagesDTO;
  lang: string;
  releasedAt: string | null;
}

export interface PriceSnapshotDTO {
  date: string;
  usd: number | null;
  usdFoil: number | null;
  eur: number | null;
  eurFoil: number | null;
  tix: number | null;
}

export interface InventoryItemDTO {
  id: string;
  cardId: string;
  quantity: number;
  foil: boolean;
  condition: CardCondition;
  language: string;
  notes: string | null;
  acquiredAt: string | null;
  acquiredPriceUsd: number | null;
}

export interface InventoryItemViewDTO extends InventoryItemDTO {
  card: CardDTO | null;
  latestPrice: PriceSnapshotDTO | null;
}

export interface IdentifyCandidateDTO {
  card: CardDTO;
  latestPrice: PriceSnapshotDTO | null;
  confidence: number;
}

export interface PrintingDTO {
  card: CardDTO;
  latestPrice: PriceSnapshotDTO | null;
}

export interface InventoryValueDTO {
  totalUsd: number;
  itemsCounted: number;
  itemsMissingPrice: number;
}

export interface IdentifyCardRequest {
  ocrText: string;
  setCodeHint?: string;
  maxCandidates?: number;
}

export interface SearchCardsParams {
  name?: string;
  colors?: string[];
  rarity?: string;
  setCode?: string;
  limit?: number;
  offset?: number;
}

export type InventorySortField = "name" | "color" | "rarity" | "setCode" | "createdAt";
export type SortDirection = "asc" | "desc";

export interface ListInventoryParams {
  colors?: string[];
  rarity?: string;
  setCode?: string;
  sortBy?: InventorySortField;
  sortDir?: SortDirection;
  limit?: number;
  offset?: number;
}

export interface AddInventoryItemRequest {
  cardId: string;
  quantity?: number;
  foil?: boolean;
  condition?: CardCondition;
  language?: string;
  notes?: string;
  acquiredAt?: string;
  acquiredPriceUsd?: number;
}

export interface UpdateInventoryItemRequest {
  cardId?: string;
  quantity?: number;
  condition?: CardCondition;
  notes?: string | null;
}
