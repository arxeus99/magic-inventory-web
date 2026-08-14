import { MagicInventoryApiClient } from "./api/client";
import { config } from "./config";

export const apiClient = new MagicInventoryApiClient({
  baseUrl: config.apiBaseUrl,
  apiKey: config.apiKey,
});
