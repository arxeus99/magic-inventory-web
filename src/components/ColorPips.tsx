const COLOR_VARS: Record<string, string> = {
  W: "var(--mana-w)",
  U: "var(--mana-u)",
  B: "var(--mana-b)",
  R: "var(--mana-r)",
  G: "var(--mana-g)",
};

export function ColorPips({ colors }: { colors: string[] }) {
  if (colors.length === 0) {
    return <span className="color-pips" title="Incolora">
      <span className="color-pip" style={{ background: "#d9d5cb" }} />
    </span>;
  }

  return (
    <span className="color-pips" title={colors.join("")}>
      {colors.map((c) => (
        <span key={c} className="color-pip" style={{ background: COLOR_VARS[c] ?? "#ccc" }} />
      ))}
    </span>
  );
}
