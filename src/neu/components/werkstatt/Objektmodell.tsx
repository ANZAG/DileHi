import { Suspense } from "react";
import { Ladekreis } from "@/components/ui/ladekreis";
import { useBilder, useTafeln } from "@/hooks/useBibliothek";
import { modelleVon } from "@/lib/bibliothek";
import { lazyPage } from "@/lib/nachladen";

const Modellansicht = lazyPage(() => import("@/components/bibliothek/Modellansicht"));

/** Das 3D-Modell einer Tafel zum Drehen. */
export function Objektmodell({ tafel: id }: { tafel: string }) {
  const { data: tafeln } = useTafeln();
  const { data: bilder } = useBilder();
  if (!tafeln || !bilder) return <Ladekreis />;
  const tafel = tafeln.find((t) => t.id === id);
  const [modell] = tafel ? modelleVon(tafel, bilder) : [];
  if (!modell) return <p>Das Modell ist noch nicht in der Bibliothek angekommen. Sieh später noch einmal nach.</p>;
  return <div className="objektmodell"><Suspense fallback={<Ladekreis />}><Modellansicht modell={modell} /></Suspense></div>;
}
