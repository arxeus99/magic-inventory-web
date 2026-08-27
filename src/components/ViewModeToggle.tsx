import type { ViewMode } from "../lib/useViewMode";

export function ViewModeToggle({ mode, onChange }: { mode: ViewMode; onChange: (mode: ViewMode) => void }) {
  return (
    <div className="view-mode-toggle" role="group" aria-label="Modo de vista">
      <button
        type="button"
        className={mode === "list" ? "active" : ""}
        title="Vista en lista"
        aria-label="Vista en lista"
        onClick={() => onChange("list")}
      >
        ☰
      </button>
      <button
        type="button"
        className={mode === "grid" ? "active" : ""}
        title="Vista en cuadrícula"
        aria-label="Vista en cuadrícula"
        onClick={() => onChange("grid")}
      >
        ▦
      </button>
    </div>
  );
}
