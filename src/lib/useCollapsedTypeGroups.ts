import { useEffect, useState } from "react";

const STORAGE_KEY = "magic-inventory:collapsed-type-groups";

function readStored(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

/** Qué grupos de tipo de carta están colapsados — compartido entre inventario y mazos, y persistido entre sesiones. */
export function useCollapsedTypeGroups() {
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set(readStored()));

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...collapsed]));
  }, [collapsed]);

  function toggle(label: string) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  }

  return { collapsed, toggle };
}
