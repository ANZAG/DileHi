import type { VisibilityFilter } from "@/components/events/types";

const STUFEN: { wert: VisibilityFilter; text: string }[] = [
  { wert: "all", text: "Alle" },
  { wert: "public", text: "Öffentlich" },
  { wert: "internal", text: "Intern" },
];

/**
 * Umschalter „Alle / Öffentlich / Intern“ – gilt für die Liste und den
 * Kalender zugleich und steht deshalb über beiden.
 */
export default function Sichtbarkeitsfilter({
  wert, setWert,
}: { wert: VisibilityFilter; setWert: (f: VisibilityFilter) => void }) {
  return (
    <div role="group" aria-label="Welche Veranstaltungen zeigen" className="umschalter">
      {STUFEN.map(({ wert: f, text }) => (
        <button key={f} type="button" onClick={() => setWert(f)} aria-pressed={wert === f}>{text}</button>
      ))}
    </div>
  );
}
