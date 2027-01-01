import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { ladeQuellenOhneSharePointDatei, quellenSchluessel } from "@/daten/quellen";
import { useKategorien } from "@/hooks/useKategorien";

export interface GewaehlteQuelle { id: string; title: string; epoch: string }

/**
 * Eine Quelle ohne Datei aussuchen. Quellen mit Datei fehlen, weil diese sonst
 * überschrieben würde; ist eine Datei verloren gegangen, steht die Quelle oben.
 */
export default function VorhandeneQuelle({ gewaehlt, onWahl }: { gewaehlt?: string; onWahl: (q: GewaehlteQuelle) => void }) {
  const kategorien = useKategorien();
  const [suche, setSuche] = useState("");
  const { data = [], isLoading } = useQuery({ queryKey: quellenSchluessel.ohneSharePointDatei(), queryFn: ladeQuellenOhneSharePointDatei });
  const wort = suche.trim().toLowerCase();
  const passend = data.filter((q) => q.title.toLowerCase().includes(wort)).sort((a, b) => Number(b.file_missing) - Number(a.file_missing));
  return (
    <div className="ordnerwahl">
      {data.length > 6 && <input aria-label="Quelle suchen" placeholder="Quelle suchen" value={suche} onChange={(e) => setSuche(e.target.value)} />}
      <div className="baum" role="radiogroup" aria-label="Quelle">
        {passend.map((q) => (
          <button key={q.id} type="button" role="radio" aria-checked={q.id === gewaehlt} onClick={() => onWahl(q)}>
            <span>{q.title}<small>{q.file_missing ? "Datei fehlt" : "Noch ohne Datei"}, {kategorien.find((k) => k.value === q.epoch)?.label ?? q.epoch}</small></span>
            {q.id === gewaehlt && <Check aria-hidden className="haken" />}
          </button>
        ))}
        {!isLoading && passend.length === 0 && <p>{data.length ? "Keine passende Quelle." : "Alle Quellen haben schon eine Datei."}</p>}
      </div>
    </div>
  );
}
