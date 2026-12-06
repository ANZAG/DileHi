import { Globe } from "lucide-react";
import type { VisibilityFilter } from "./types";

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
    <div role="group" aria-label="Welche Veranstaltungen zeigen" className="flex items-center gap-1.5 p-1 bg-muted rounded-lg w-fit">
      {STUFEN.map(({ wert: f, text }) => (
        <button
          key={f}
          type="button"
          onClick={() => setWert(f)}
          aria-pressed={wert === f}
          className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
            wert === f
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {f === "public" && <Globe size={12} aria-hidden />}
          {text}
        </button>
      ))}
    </div>
  );
}
