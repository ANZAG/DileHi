import { useState } from "react";
import { Link } from "react-router-dom";
import { Text } from "@/components/bibliothek/Bausteine";
import { useBildAdresse } from "@/hooks/useBibliothek";
import type { Zeichenbuch } from "@/lib/bibliothekKapitel";
import { Angaben, Auswahl } from "./Modellschau";

function Schrittbild({ pfad }: { pfad: string }) {
  const adresse = useBildAdresse(pfad, "vorschau");
  const src = adresse?.preview ?? adresse?.full;
  // Was zu sehen ist, steht als Satz darunter.
  return src ? <img src={src} alt="" loading="lazy" decoding="async" /> : null;
}

/** Zeichnungen zum Nachmachen: erst die Übung, dann das Blatt, darunter seine Schritte. */
export function Zeichenblaetter({ buch, nummern }: { buch: Zeichenbuch; nummern: ReadonlyMap<string, number> }) {
  const [gruppe, setGruppe] = useState(buch.gruppen[0]);
  const [blatt, setBlatt] = useState(buch.gruppen[0]?.blaetter[0]);
  if (!gruppe || !blatt) return null;
  return (
    <section className="zeichenbuch" aria-label={buch.titel ?? "Zeichenblätter"}>
      {buch.titel && <h3>{buch.titel}</h3>}
      <Text inhalt={buch.text} lesetext nummern={nummern} className="vorspann" />
      {buch.gruppen.length > 1 && (
        <Auswahl name="Übung" className="pillen" eintraege={buch.gruppen.map((g) => ({ wert: g, text: g.name }))} gewaehlt={gruppe} waehle={(g) => { setGruppe(g); setBlatt(g.blaetter[0]); }} />
      )}
      <Auswahl name="Blatt" className="wahlband" eintraege={gruppe.blaetter.map((b) => ({ wert: b, text: <><i>{b.nr}</i> {b.titel}</> }))} gewaehlt={blatt} waehle={setBlatt} />
      <div className="blatt" aria-live="polite">
        <Text inhalt={blatt.text} lesetext nummern={nummern} className="vorspann" />
        <ol>
          {blatt.schritte.map((s, i) => <li key={`${blatt.nr}-${i}`}><Schrittbild pfad={s.bild} /><Text inhalt={s.text} lesetext nummern={nummern} /></li>)}
        </ol>
        {blatt.angaben && <Angaben angaben={blatt.angaben} nummern={nummern} />}
        {blatt.tafel && <Link className="bildquelle" to={`/intern/bibliothek/tafel/${blatt.tafel}`}>Das ganze Blatt mit Quellen</Link>}
      </div>
    </section>
  );
}
