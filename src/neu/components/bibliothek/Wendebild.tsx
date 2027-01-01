import { useState } from "react";
import { Text } from "@/components/bibliothek/Bausteine";
import { useBildAdresse } from "@/hooks/useBibliothek";
import type { Blockbild } from "@/lib/bibliothekKapitel";
import { useBildpfad } from "./Textbild";

function Seite({ bild }: { bild: string }) {
  const adresse = useBildAdresse(useBildpfad(bild));
  const src = adresse?.full ?? adresse?.preview;
  return src ? <img src={src} alt="" loading="lazy" /> : <span />;
}

/** Ein flaches Stück mit zwei Seiten; Antippen dreht es um. */
export function Wendebild({ bild: { bild, text, quelle, alt, rueckseite = "" }, nummern }: { bild: Blockbild; nummern: ReadonlyMap<string, number> }) {
  const [gedreht, setGedreht] = useState(false);
  const [vorn, hinten = ""] = alt.split(/\s*\/\s*/);
  return (
    <figure className="textbild wendebild">
      <button type="button" className={`dreh ${gedreht ? "hinten" : ""}`} aria-label={`${gedreht ? `Rückseite: ${hinten}` : `Vorderseite: ${vorn}`}. Umdrehen`} onClick={() => setGedreht(!gedreht)}>
        <span className="seiten"><Seite bild={bild} /><Seite bild={rueckseite} /></span>
        {/* Ohne den Zusatz sähe eine leere Rückseite wie ein Fehler aus. */}
        <span className="seite"><span>{gedreht ? `Rückseite${/leer$/.test(hinten) ? ", leer" : ""}` : "Vorderseite"}</span><u>Umdrehen</u></span>
      </button>
      <figcaption>
        <Text inhalt={text} lesetext nummern={nummern} />
        {quelle && <Text inhalt={quelle} lesetext className="bildquelle" />}
      </figcaption>
    </figure>
  );
}
