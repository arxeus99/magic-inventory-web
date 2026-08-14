import { useState } from "react";
import { setIconUrl } from "../lib/scryfall";

/** El símbolo de expansión tal como aparece impreso en la carta — más fácil de reconocer que el nombre del set. */
export function SetIcon({ setCode, title }: { setCode: string; title?: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span className="set-icon set-icon--fallback" title={title ?? setCode}>
        {setCode.slice(0, 2).toUpperCase()}
      </span>
    );
  }

  return (
    <span className="set-icon" title={title ?? setCode}>
      <img src={setIconUrl(setCode)} alt={title ?? setCode} onError={() => setFailed(true)} />
    </span>
  );
}
