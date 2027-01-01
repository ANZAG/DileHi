import { Link } from "react-router-dom";
import { Box } from "lucide-react";
import { BildAnsicht } from "@/components/bibliothek/Bausteine";
import { useBilder } from "@/hooks/useBibliothek";
import { datierungText, modelleVon } from "@/lib/bibliothek";
import type { Bildstelle } from "@/neu/hooks/useBuch";

/**
 * Ein Bild im Buch: Antippen zeigt es groß, die Unterschrift führt zur
 * Bildtafel mit allen Angaben und, wo es eines gibt, zum 3D-Modell.
 */
export function Abbildung({ stelle: { tafel, pfad } }: { stelle: Bildstelle }) {
  const { data: bilder } = useBilder();
  const in3d = !!bilder && modelleVon(tafel, bilder).length > 0;
  const datierung = datierungText(tafel);
  return (
    <figure className="abbildung">
      <BildAnsicht pfad={pfad} vorschau alt={tafel.title} beschriftung={tafel.title} />
      <figcaption>
        <Link to={`/intern/bibliothek/tafel/${tafel.id}`}>{tafel.title}</Link>
        {datierung && <small>{datierung}</small>}
        {in3d && <small className="in3d"><Box aria-hidden strokeWidth={1.7} /> mit 3D-Modell</small>}
      </figcaption>
    </figure>
  );
}
