import { createContext, useContext } from "react";
import { Link } from "react-router-dom";
import { BildAnsicht, Text } from "@/components/bibliothek/Bausteine";
import { useTafeln } from "@/hooks/useBibliothek";
import type { Blockbild, Linienbild } from "@/lib/bibliothekKapitel";
import { useSchmal } from "@/neu/hooks/useSchmal";
import { Linienzug } from "./Linienzug";

/** Zu Bildern mit kleiner Schrift die Fassung fürs Handy, in der sie größer ist. */
export const Handybilder = createContext<Record<string, string>>({});

/** Das Bild, das auf diesem Bildschirm zu lesen ist. */
export function useLesbar(): (bild: string) => string {
  const handybilder = useContext(Handybilder);
  const schmal = useSchmal();
  return (bild) => (schmal && handybilder[bild]) || bild;
}

/** Der Pfad eines Bildes im Ordner `bilder/`, auch wenn nur die Kennung seiner Tafel bekannt ist. */
export function useBildpfad(bild: string): string | null {
  const { data: tafeln = [] } = useTafeln();
  if (bild.includes("/")) return bild;
  const tafel = tafeln.find((t) => t.id === bild);
  if (!tafel?.file) return null;
  return tafel.file.includes("/") ? tafel.file : `${tafel.presentation_id}/${tafel.file}`;
}

/** Ein Bild im Text eines Kapitels: Antippen zeigt es groß, die Quelle führt zur Bildtafel. */
export function Textbild({ bild: { bild, text, quelle, alt }, nummern, linien }: {
  bild: Blockbild;
  nummern: ReadonlyMap<string, number>;
  /** Linien der Zeichnung, die beim Scrollen entstehen. */
  linien?: Linienbild;
}) {
  const lesbar = useLesbar();
  const pfad = useBildpfad(lesbar(bild));
  const tafel = bild.includes("/") ? null : bild;
  const beschreibung = alt || text.replace(/\*\*|\s*\([^)]*\)/g, "");
  return (
    <figure className={`textbild ${linien ? "mit-linien" : ""}`}>
      <BildAnsicht pfad={pfad} vorschau alt={beschreibung} beschriftung={beschreibung} />
      {linien && <Linienzug linien={{ ...linien, bild: lesbar(linien.bild), ohne: lesbar(linien.ohne) }} />}
      {(text || quelle) && (
        <figcaption>
          <Text inhalt={text} lesetext nummern={nummern} />
          {tafel ? <Link to={`/intern/bibliothek/tafel/${tafel}`}>{quelle || "Zur Bildtafel"}</Link> : quelle && <Text inhalt={quelle} lesetext className="bildquelle" />}
        </figcaption>
      )}
    </figure>
  );
}
