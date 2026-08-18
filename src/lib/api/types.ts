/**
 * Tipos compartidos entre la API (apps/api), la web (apps/web) y la futura app
 * React Native. Reflejan exactamente el JSON que devuelve la API sobre HTTP
 * (las fechas viajan como strings ISO, no como `Date`).
 */

// --- Auth ---

export interface UserDTO {
  id: string;
  email: string;
  username: string;
  emailVerified: boolean;
  isAdmin: boolean;
}

export interface AdminUserDTO {
  id: string;
  email: string;
  username: string;
  emailVerified: boolean;
  createdAt: string;
}

export interface RegisterRequest {
  email: string;
  username: string;
  password: string;
}

export interface RegisterResult {
  email: string;
}

export interface VerifyEmailRequest {
  email: string;
  code: string;
}

export interface ResendCodeRequest {
  email: string;
}

export interface LoginRequest {
  emailOrUsername: string;
  password: string;
}

export interface AuthResult {
  token: string;
  user: UserDTO;
}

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

export type LegalityStatus = "legal" | "not_legal" | "banned" | "restricted";
export type Legalities = Record<string, LegalityStatus>;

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
  legalities: Legalities;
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
  totalEur: number;
  itemsCounted: number;
  itemsMissingPrice: number;
}

export interface InventorySetSummaryDTO {
  setCode: string;
  setName: string;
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
  name?: string;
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

// --- Wishlist ("buscados") ---

export interface WishlistItemDTO {
  id: string;
  cardId: string;
  quantity: number;
  foil: boolean;
  notes: string | null;
}

export interface WishlistItemViewDTO extends WishlistItemDTO {
  card: CardDTO | null;
  latestPrice: PriceSnapshotDTO | null;
}

export interface AddWishlistItemRequest {
  cardId: string;
  quantity?: number;
  foil?: boolean;
  notes?: string;
}

export interface UpdateWishlistItemRequest {
  quantity?: number;
  notes?: string | null;
}

export interface CardOwnershipDTO {
  ownedQuantity: number;
  wishlistQuantity: number;
}

// --- Mazos ---

export const DECK_FORMATS = ["standard", "commander"] as const;
export type DeckFormat = (typeof DECK_FORMATS)[number];

export interface DeckDTO {
  id: string;
  name: string;
  format: DeckFormat;
  commanderCardId: string | null;
}

export interface DeckSummaryDTO {
  id: string;
  name: string;
  format: DeckFormat;
  cardCount: number;
  hasCommander: boolean;
}

export type DeckViolationCode =
  | "DECK_SIZE"
  | "TOO_MANY_COPIES"
  | "MISSING_COMMANDER"
  | "INVALID_COMMANDER"
  | "COMMANDER_BANNED"
  | "COLOR_IDENTITY"
  | "CARD_BANNED"
  | "CARD_NOT_LEGAL"
  | "UNKNOWN_CARD";

export interface DeckViolationDTO {
  code: DeckViolationCode;
  message: string;
  cardId?: string;
}

export interface DeckValidationDTO {
  legal: boolean;
  violations: DeckViolationDTO[];
}

export interface DeckCardViewDTO {
  cardId: string;
  quantity: number;
  card: CardDTO | null;
  latestPrice: PriceSnapshotDTO | null;
  ownedQuantity: number;
}

export interface DeckDetailDTO {
  deck: DeckDTO;
  commander: DeckCardViewDTO | null;
  entries: DeckCardViewDTO[];
  validation: DeckValidationDTO;
  totalValueUsd: number | null;
  totalValueEur: number | null;
}

export interface CreateDeckRequest {
  name: string;
  format: DeckFormat;
}

export interface UpdateDeckRequest {
  name?: string;
  commanderCardId?: string | null;
}

export interface AddCardToDeckRequest {
  cardId: string;
  quantity?: number;
}

// --- Mazos preconstruidos (Commander) ---

export interface PreconDeckSummaryDTO {
  id: string;
  name: string;
  setCode: string;
  releaseDate: string | null;
}

export interface PreconDeckCardRefDTO {
  scryfallId: string;
  name: string;
  quantity: number;
  isCommander: boolean;
}

export interface PreconDeckDetailDTO {
  id: string;
  name: string;
  setCode: string;
  releaseDate: string | null;
  commander: PreconDeckCardRefDTO | null;
  cards: PreconDeckCardRefDTO[];
}

export interface ImportPreconDeckRequest {
  deckName?: string;
}

export interface MissingCollectionCardDTO {
  cardId: string;
  name: string;
  neededQuantity: number;
  ownedQuantity: number;
}

export interface ImportPreconDeckResultDTO {
  deckId: string;
  missingFromCollection: MissingCollectionCardDTO[];
}
