import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import type { Wiese } from "./lagerflaeche";
import { zahlAus } from "@/lib/geld";

const alsText = (n?: number) => (n ? String(n).replace(".", ",") : "");
const alsZahl = (s: string) => {
  const n = zahlAus(s);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** Breite und Tiefe der Wiese; gilt erst, wenn beides dasteht, und entfällt mit leeren Feldern. */
export default function Wiesenmass({ wiese, onChange }: { wiese?: Wiese | null; onChange: (w: Wiese | null) => void }) {
  const [breite, setBreite] = useState(alsText(wiese?.breite));
  const [tiefe, setTiefe] = useState(alsText(wiese?.tiefe));
  useEffect(() => {
    setBreite(alsText(wiese?.breite));
    setTiefe(alsText(wiese?.tiefe));
  }, [wiese?.breite, wiese?.tiefe]);

  const uebernimm = () => {
    const b = alsZahl(breite);
    const t = alsZahl(tiefe);
    if (b && t) {
      if (b !== wiese?.breite || t !== wiese?.tiefe) onChange({ breite: b, tiefe: t });
    } else if (!breite.trim() && !tiefe.trim() && wiese) {
      onChange(null);
    }
  };
  const feld = { inputMode: "decimal" as const, autoComplete: "off", className: "wiesenfeld w-20 text-center", onBlur: uebernimm };
  return (
    <span className="wiesenmass inline-flex items-center gap-2" onKeyDown={(e) => { if (e.key === "Enter") uebernimm(); }}>
      <Input {...feld} aria-label="Breite der Wiese in Metern" placeholder="breit" value={breite} onChange={(e) => setBreite(e.target.value)} />
      <span aria-hidden>×</span>
      <Input {...feld} aria-label="Tiefe der Wiese in Metern" placeholder="tief" value={tiefe} onChange={(e) => setTiefe(e.target.value)} />
      <span>m</span>
    </span>
  );
}
