import { useEffect, useRef, useState } from "react";
import type { InventorySetSummaryDTO } from "../lib/api";
import { SetIcon } from "./SetIcon";

/** Selector de expansión con icono — un <select> nativo no puede mostrar imágenes en sus opciones. */
export function SetFilterDropdown({
  sets,
  value,
  onChange,
}: {
  sets: InventorySetSummaryDTO[];
  value: string;
  onChange: (setCode: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selected = sets.find((s) => s.setCode === value);

  function choose(setCode: string) {
    onChange(setCode);
    setOpen(false);
  }

  return (
    <div className="set-filter" ref={rootRef}>
      <button type="button" className="set-filter__trigger" onClick={() => setOpen((o) => !o)}>
        {selected ? (
          <>
            <SetIcon setCode={selected.setCode} title={selected.setName} />
            <span>{selected.setName}</span>
          </>
        ) : (
          <span>Todas</span>
        )}
        <span className="set-filter__chevron">▾</span>
      </button>
      {open && (
        <div className="set-filter__menu">
          <button
            type="button"
            className={`set-filter__option${value === "" ? " selected" : ""}`}
            onClick={() => choose("")}
          >
            Todas las expansiones
          </button>
          {sets.map((s) => (
            <button
              key={s.setCode}
              type="button"
              className={`set-filter__option${value === s.setCode ? " selected" : ""}`}
              onClick={() => choose(s.setCode)}
            >
              <SetIcon setCode={s.setCode} title={s.setName} />
              <span>{s.setName}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
