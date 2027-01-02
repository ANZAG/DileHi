import { useState } from "react";
import { Text } from "@/components/bibliothek/Bausteine";
import type { Spielanleitung } from "@/lib/spiele/anleitung";
import { schachziele, type Schachzeit } from "@/lib/spiele/gangarten";
import type { Figurenart, Stein } from "@/lib/spiele/typen";
import { Auswahl } from "../Modellschau";
import { Spielbrett } from "./Spielbrett";
import { Figurbild } from "./Figuren";

const HEUTE: Partial<Record<Figurenart, string>> = { "König": "König", "Königin": "Dame", Alter: "Läufer", Ritter: "Springer", Roch: "Turm", Vende: "Bauer" };

/** Zeigt, wohin jede Schachfigur zieht, und stellt um 1300 und heute nebeneinander. */
export function Figurenschule({ figuren, nummern }: { figuren: NonNullable<Spielanleitung["figuren"]>; nummern: ReadonlyMap<string, number> }) {
  const [figur, setFigur] = useState(figuren[0]);
  const [zeit, setZeit] = useState<Schachzeit>("1300");
  const stein: Stein = { id: "figur", farbe: "hell", art: figur.art, ort: figur.feld };
  const gegner = figur.art === "Vende" ? schachziele(stein, new Map(), zeit).filter((z) => z.nur === "schlag").map((z, i): Stein => ({ id: `gegner${i}`, farbe: "dunkel", art: "Vende", ort: z.feld })) : [];
  const ziele = schachziele(stein, new Map(gegner.map((g) => [g.ort, g])), zeit);
  const jetzt = ziele.filter((z) => !z.erster);
  const sprung = ziele.filter((z) => z.erster && !jetzt.some((j) => j.feld === z.feld));
  return (
    <div className="spielfeld">
      <div className="tischplatte">
        <Spielbrett art="schach" steine={[stein, ...gegner]} zeige={jetzt.map((z) => z.feld)} blass={sprung.map((z) => z.feld)} beschreibung={`${figur.art} ${zeit === "1300" ? "um 1300" : "heute"}: ${jetzt.length} Felder erreichbar${sprung.length ? `, beim ersten Zug ${sprung.length} weitere` : ""}`} />
      </div>
      <div className="spielschritt figurenschule">
        <div className="figurenwahl" role="group" aria-label="Figur">
          {figuren.map((f) => (
            <button key={f.art} type="button" aria-pressed={f === figur} onClick={() => setFigur(f)}>
              <svg viewBox="-10 -11 20 22" aria-hidden><g className="stein dunkel"><Figurbild art={f.art} /></g></svg>{f.art}
            </button>
          ))}
        </div>
        <Auswahl name="Zeit" className="pillen" eintraege={[{ wert: "1300" as const, text: "Um 1300" }, { wert: "heute" as const, text: "Heute" }]} gewaehlt={zeit} waehle={setZeit} />
        <h4>{zeit === "1300" ? figur.art : HEUTE[figur.art]}</h4>
        <Text inhalt={figur.text} lesetext nummern={nummern} />
        <p className="legende"><i /> jeder Zug{sprung.length > 0 && <><i className="blass" /> nur beim allerersten Zug</>}</p>
      </div>
    </div>
  );
}
