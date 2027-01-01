import { Link } from "react-router-dom";
import { BildAnsicht, Text } from "@/components/bibliothek/Bausteine";
import { useTafeln } from "@/hooks/useBibliothek";
import type { Blockbild } from "@/lib/bibliothekKapitel";

/** Der Pfad eines Bildes im Ordner `bilder/`, auch wenn nur die Kennung seiner Tafel bekannt ist. */
export function useBildpfad(bild: string): string | null {
  const { data: tafeln = [] } = useTafeln();
  if (bild.includes("/")) return bild;
  const tafel = tafeln.find((t) => t.id === bild);
  if (!tafel?.file) return null;
  return tafel.file.includes("/") ? tafel.file : `${tafel.presentation_id}/${tafel.file}`;
}

/** Ein Bild im Text eines Kapitels: Antippen zeigt es groß, die Quelle führt zur Bildtafel. */
export function Textbild({ bild: { bild, text, quelle, alt }, nummern }: { bild: Blockbild; nummern: ReadonlyMap<string, number> }) {
  const pfad = useBildpfad(bild);
  const tafel = bild.includes("/") ? null : bild;
  const beschreibung = alt || text.replace(/\*\*|\s*\([^)]*\)/g, "");
  return (
    <figure className="textbild">
      <BildAnsicht pfad={pfad} vorschau alt={beschreibung} beschriftung={beschreibung} />
      {(text || quelle) && (
        <figcaption>
          <Text inhalt={text} lesetext nummern={nummern} />
          {tafel ? <Link to={`/intern/bibliothek/tafel/${tafel}`}>{quelle || "Zur Bildtafel"}</Link> : quelle && <Text inhalt={quelle} lesetext className="bildquelle" />}
        </figcaption>
      )}
    </figure>
  );
}
