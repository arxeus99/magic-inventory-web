import { useEffect, useState } from "react";

export type ViewMode = "list" | "grid";

function storageKey(key: string) {
  return `magic-inventory:view-mode:${key}`;
}

function readStored(key: string): ViewMode {
  try {
    const raw = localStorage.getItem(storageKey(key));
    return raw === "grid" ? "grid" : "list";
  } catch {
    return "list";
  }
}

/** Persiste el modo de vista (lista/grid) de una página concreta en localStorage. */
export function useViewMode(key: string) {
  const [mode, setMode] = useState<ViewMode>(() => readStored(key));

  useEffect(() => {
    localStorage.setItem(storageKey(key), mode);
  }, [key, mode]);

  return { mode, setMode };
}
