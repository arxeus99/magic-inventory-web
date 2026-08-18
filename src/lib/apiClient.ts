import { MagicInventoryApiClient } from "./api/client";
import { authStorage } from "./authStorage";
import { config } from "./config";

export const apiClient = new MagicInventoryApiClient({
  baseUrl: config.apiBaseUrl,
  token: authStorage.getToken(),
});
