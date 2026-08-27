import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { CardDTO } from "./api";
import { apiClient } from "./apiClient";

const MIN_QUERY_LENGTH = 2;
const DEBOUNCE_MS = 250;

/** Autocompletado de cartas en vivo (inglés o cualquier otro idioma) con debounce compartido. */
export function useCardAutocomplete(text: string) {
  const [debouncedText, setDebouncedText] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebouncedText(text.trim()), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [text]);

  const query = useQuery({
    queryKey: ["card-autocomplete", debouncedText],
    queryFn: () => apiClient.autocompleteCards(debouncedText),
    enabled: debouncedText.length >= MIN_QUERY_LENGTH,
  });

  const cards: CardDTO[] = query.data?.cards ?? [];
  return { cards, isFetching: query.isFetching, debouncedText, active: debouncedText.length >= MIN_QUERY_LENGTH };
}
