import type {
  AddCardToDeckRequest,
  AddInventoryItemRequest,
  AddWishlistItemRequest,
  AdminUserDTO,
  AuthResult,
  CardDTO,
  CardOwnershipDTO,
  CreateDeckRequest,
  DeckDTO,
  DeckDetailDTO,
  DeckSummaryDTO,
  GoogleLoginRequest,
  IdentifyCandidateDTO,
  IdentifyCardRequest,
  ImportPreconDeckRequest,
  ImportPreconDeckResultDTO,
  InventoryItemDTO,
  InventoryItemViewDTO,
  InventorySetSummaryDTO,
  InventoryValueDTO,
  ListInventoryParams,
  MatchCardInstanceDTO,
  MatchDTO,
  PreconDeckDetailDTO,
  PreconDeckSummaryDTO,
  PreconDiffResultDTO,
  PriceSnapshotDTO,
  PrintingDTO,
  SearchCardsParams,
  UpdateDeckRequest,
  UpdateInventoryItemRequest,
  UpdateWishlistItemRequest,
  UserDTO,
  WishlistItemDTO,
  WishlistItemViewDTO,
} from "./types";

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export interface MagicInventoryApiClientConfig {
  /** p.ej. "http://localhost:3000" o "https://magic-inventory-api.onrender.com" */
  baseUrl: string;
  /** Token de sesión (JWT) del usuario, si ya hay uno guardado al construir el cliente. */
  token?: string | null;
}

function buildQueryString(params: object): string {
  const search = new URLSearchParams();
  const entries = Object.entries(params) as [string, string | number | string[] | undefined][];
  for (const [key, value] of entries) {
    if (value === undefined) continue;
    search.set(key, Array.isArray(value) ? value.join(",") : String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

/**
 * Cliente HTTP para la API de Magic Inventory. Usa `fetch`, disponible tal cual
 * en navegadores, React Native y Node 18+, por lo que este archivo se comparte
 * sin cambios entre la web (apps/web) y la futura app React Native.
 */
export class MagicInventoryApiClient {
  private readonly baseUrl: string;
  private token: string | null;

  constructor(config: MagicInventoryApiClientConfig) {
    this.baseUrl = config.baseUrl;
    this.token = config.token ?? null;
  }

  /** Guarda (o borra, con null) el token de sesión usado en el resto de peticiones. */
  setToken(token: string | null): void {
    this.token = token;
  }

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(options.headers as Record<string, string> | undefined),
    };
    return this.requestRaw<T>(path, { ...options, headers });
  }

  /** Como request(), pero sin forzar Content-Type: application/json — para multipart
   * (FormData), donde el navegador tiene que poner su propio boundary. */
  private async requestRaw<T>(path: string, options: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = { ...(options.headers as Record<string, string> | undefined) };
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }

    const res = await fetch(`${this.baseUrl}${path}`, { ...options, headers });

    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new ApiError(
        res.status,
        body?.error?.code ?? "UNKNOWN_ERROR",
        body?.error?.message ?? res.statusText,
      );
    }

    if (res.status === 204) {
      return undefined as T;
    }
    return (await res.json()) as T;
  }

  // --- Auth ---

  loginWithGoogle(input: GoogleLoginRequest): Promise<AuthResult> {
    return this.request("/auth/google", { method: "POST", body: JSON.stringify(input) });
  }

  getMe(): Promise<{ user: UserDTO }> {
    return this.request("/auth/me");
  }

  // --- Admin ---

  listUsers(): Promise<{ users: AdminUserDTO[] }> {
    return this.request("/admin/users");
  }

  deleteUser(id: string): Promise<void> {
    return this.request(`/admin/users/${id}`, { method: "DELETE" });
  }

  identifyCard(input: IdentifyCardRequest): Promise<{ candidates: IdentifyCandidateDTO[] }> {
    return this.request("/cards/identify", { method: "POST", body: JSON.stringify(input) });
  }

  /** Reconocimiento por imagen (hash perceptual contra el índice local) — alternativa al
   * OCR de identifyCard, útil cuando el nombre no se lee bien (letra pequeña, mala luz). */
  recognizeCardImage(image: Blob): Promise<{ candidates: IdentifyCandidateDTO[] }> {
    const formData = new FormData();
    formData.append("image", image, "card.jpg");
    return this.requestRaw("/cards/recognize", { method: "POST", body: formData });
  }

  searchCards(params: SearchCardsParams = {}): Promise<{ cards: CardDTO[] }> {
    return this.request(`/cards${buildQueryString(params)}`);
  }

  getCard(id: string): Promise<{ card: CardDTO; latestPrice: PriceSnapshotDTO | null }> {
    return this.request(`/cards/${id}`);
  }

  getPriceHistory(id: string, days?: number): Promise<{ history: PriceSnapshotDTO[] }> {
    return this.request(`/cards/${id}/price-history${buildQueryString({ days })}`);
  }

  listPrintings(name: string): Promise<{ printings: PrintingDTO[] }> {
    return this.request(`/cards/printings${buildQueryString({ name })}`);
  }

  autocompleteCards(q: string, limit?: number): Promise<{ cards: CardDTO[] }> {
    return this.request(`/cards/autocomplete${buildQueryString({ q, limit })}`);
  }

  addInventoryItem(input: AddInventoryItemRequest): Promise<{ item: InventoryItemDTO }> {
    return this.request("/inventory", { method: "POST", body: JSON.stringify(input) });
  }

  listInventory(params: ListInventoryParams = {}): Promise<{ items: InventoryItemViewDTO[]; total: number }> {
    return this.request(`/inventory${buildQueryString(params)}`);
  }

  listInventorySets(): Promise<{ sets: InventorySetSummaryDTO[] }> {
    return this.request("/inventory/sets");
  }

  updateInventoryItem(id: string, input: UpdateInventoryItemRequest): Promise<{ item: InventoryItemDTO }> {
    return this.request(`/inventory/${id}`, { method: "PATCH", body: JSON.stringify(input) });
  }

  removeInventoryItem(id: string): Promise<void> {
    return this.request(`/inventory/${id}`, { method: "DELETE" });
  }

  getInventoryValue(): Promise<InventoryValueDTO> {
    return this.request("/inventory/value");
  }

  getCardOwnership(oracleId: string): Promise<CardOwnershipDTO> {
    return this.request(`/cards/oracle/${oracleId}/ownership`);
  }

  // --- Wishlist ---

  addWishlistItem(input: AddWishlistItemRequest): Promise<{ item: WishlistItemDTO }> {
    return this.request("/wishlist", { method: "POST", body: JSON.stringify(input) });
  }

  listWishlist(): Promise<{ items: WishlistItemViewDTO[] }> {
    return this.request("/wishlist");
  }

  updateWishlistItem(id: string, input: UpdateWishlistItemRequest): Promise<{ item: WishlistItemDTO }> {
    return this.request(`/wishlist/${id}`, { method: "PATCH", body: JSON.stringify(input) });
  }

  removeWishlistItem(id: string): Promise<void> {
    return this.request(`/wishlist/${id}`, { method: "DELETE" });
  }

  moveWishlistItemToInventory(id: string): Promise<{ item: InventoryItemDTO }> {
    return this.request(`/wishlist/${id}/move-to-collection`, { method: "POST" });
  }

  // --- Mazos ---

  createDeck(input: CreateDeckRequest): Promise<{ deck: DeckDTO }> {
    return this.request("/decks", { method: "POST", body: JSON.stringify(input) });
  }

  listDecks(): Promise<{ decks: DeckSummaryDTO[] }> {
    return this.request("/decks");
  }

  getDeck(id: string): Promise<DeckDetailDTO> {
    return this.request(`/decks/${id}`);
  }

  updateDeck(id: string, input: UpdateDeckRequest): Promise<{ deck: DeckDTO }> {
    return this.request(`/decks/${id}`, { method: "PATCH", body: JSON.stringify(input) });
  }

  deleteDeck(id: string): Promise<void> {
    return this.request(`/decks/${id}`, { method: "DELETE" });
  }

  addCardToDeck(deckId: string, input: AddCardToDeckRequest): Promise<DeckDetailDTO> {
    return this.request(`/decks/${deckId}/cards`, { method: "POST", body: JSON.stringify(input) });
  }

  setDeckCardQuantity(deckId: string, cardId: string, quantity: number): Promise<DeckDetailDTO> {
    return this.request(`/decks/${deckId}/cards/${cardId}`, {
      method: "PATCH",
      body: JSON.stringify({ quantity }),
    });
  }

  removeCardFromDeck(deckId: string, cardId: string): Promise<DeckDetailDTO> {
    return this.request(`/decks/${deckId}/cards/${cardId}`, { method: "DELETE" });
  }

  getPreconDiff(deckId: string): Promise<PreconDiffResultDTO> {
    return this.request(`/decks/${deckId}/precon-diff`);
  }

  getDeckTokens(deckId: string): Promise<{ tokens: CardDTO[] }> {
    return this.request(`/decks/${deckId}/tokens`);
  }

  // --- Mazos preconstruidos (Commander) ---

  searchPreconDecks(query: string): Promise<{ decks: PreconDeckSummaryDTO[] }> {
    return this.request(`/precon-decks/search${buildQueryString({ q: query })}`);
  }

  getPreconDeck(id: string): Promise<PreconDeckDetailDTO> {
    return this.request(`/precon-decks/${id}`);
  }

  importPreconDeck(id: string, input: ImportPreconDeckRequest = {}): Promise<ImportPreconDeckResultDTO> {
    return this.request(`/precon-decks/${id}/import`, { method: "POST", body: JSON.stringify(input) });
  }

  // --- Partidas multijugador ---

  createMatch(deckId: string): Promise<{ match: MatchDTO }> {
    return this.request("/matches", { method: "POST", body: JSON.stringify({ deckId }) });
  }

  joinMatch(code: string, deckId: string): Promise<{ match: MatchDTO }> {
    return this.request("/matches/join", { method: "POST", body: JSON.stringify({ code, deckId }) });
  }

  getMatch(id: string): Promise<{ match: MatchDTO }> {
    return this.request(`/matches/${id}`);
  }

  startMatch(id: string): Promise<{ match: MatchDTO }> {
    return this.request(`/matches/${id}/start`, { method: "POST" });
  }

  peekMatchLibraryTop(id: string, count: number): Promise<{ cards: MatchCardInstanceDTO[] }> {
    return this.request(`/matches/${id}/peek${buildQueryString({ count })}`);
  }
}
