import { Suspense, useState } from "react";
import { Ladekreis } from "@/components/ui/ladekreis";
import { useBilder, useTafeln } from "@/hooks/useBibliothek";
import { modelleVon } from "@/lib/bibliothek";
import { lazyPage } from "@/lib/nachladen";

const Modellansicht = lazyPage(() => import("@/components/bibliothek/Modellansicht"));

/** Die 3D-Modelle einer Tafel zum Drehen; bei mehreren wählt man darüber aus. */
export function Objektmodell({ tafel: id }: { tafel: string }) {
  const { data: tafeln } = useTafeln();
  const { data: bilder } = useBilder();
  const [gewaehlt, setGewaehlt] = useState<string>();
  if (!tafeln || !bilder) return <Ladekreis />;
  const tafel = tafeln.find((t) => t.id === id);
  const modelle = tafel ? modelleVon(tafel, bilder) : [];
  if (!modelle.length) return <p>In der Bibliothek ist noch nichts angekommen. Sieh später noch einmal nach.</p>;
  const modell = modelle.find((m) => m.pfad === gewaehlt) ?? modelle[0];
  return (
    <>
      {modelle.length > 1 && (
        <ul className="modellwahl" aria-label={`${modelle.length} Modelle`}>
          {modelle.map((m) => <li key={m.pfad}><button type="button" aria-pressed={m === modell} onClick={() => setGewaehlt(m.pfad)}>{m.titel}</button></li>)}
        </ul>
      )}
      <div className="objektmodell"><Suspense fallback={<Ladekreis />}><Modellansicht key={modell.pfad} modell={modell} /></Suspense></div>
    </>
  );
}
