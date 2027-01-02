import { useMemo, useRef, useState } from "react";
import { Text } from "@/components/bibliothek/Bausteine";
import { loesungsbilder, stellungLesen, type Spielaufgabe } from "@/lib/spiele/anleitung";
import { schachaufgabe } from "@/lib/spiele/schach";
import { NAME, andere } from "@/lib/spiele/typen";
import { Auswahl } from "../Modellschau";
import { Abspieler } from "./Anleitung";
import { Spielbrett } from "./Spielbrett";
import { Partie } from "./Partie";
import { useAblauf, useImBlick } from "./useAblauf";

/** Schachaufgaben zum Selbstlösen; das Gerät verteidigt, die Lösung zeigt sich auf Wunsch. */
export function Aufgaben({ aufgaben, nummern }: { aufgaben: Spielaufgabe[]; nummern: ReadonlyMap<string, number> }) {
  const [aufgabe, setAufgabe] = useState(aufgaben[0]);
  const [hilfe, setHilfe] = useState<"tipp" | "loesung" | null>(null);
  const beginnt = aufgabe.dran ?? "hell";
  const spiel = useMemo(() => schachaufgabe(stellungLesen(aufgabe.stellung, "schach"), beginnt), [aufgabe, beginnt]);
  const rest = (gemacht: number) => aufgabe.zuege - gemacht;
  return (
    <div className="raetsel">
      <Auswahl name="Aufgabe" className="pillen" eintraege={aufgaben.map((a) => ({ wert: a, text: a.name }))} gewaehlt={aufgabe} waehle={(a) => { setAufgabe(a); setHilfe(null); }} />
      <Text inhalt={aufgabe.text} lesetext nummern={nummern} className="aufgabentext" />
      {hilfe === "loesung" ? <Loesung aufgabe={aufgabe} /> : (
        <Partie key={aufgabe.id} spiel={spiel} name={aufgabe.name} verteidigt={andere(beginnt)}
          zusatz={(n) => (rest(n) === 1 ? "Mit diesem Zug muss es matt sein." : `${NAME[beginnt]} hat noch ${rest(n)} Züge bis zum Matt.`)}
          urteil={(lage, n) => (lage.dran !== beginnt && n >= aufgabe.zuege ? { sieger: null, grund: `${aufgabe.zuege} Züge sind um, und der König ist nicht matt. Geh ein paar Züge zurück oder fang neu an.` } : null)} />
      )}
      <div className="hilfe">
        {aufgabe.tipp && hilfe !== "loesung" && (hilfe === "tipp" ? <p><b>Tipp:</b> {aufgabe.tipp}</p> : <button type="button" className="weg" onClick={() => setHilfe("tipp")}>Einen Tipp, bitte</button>)}
        <button type="button" className="weg" onClick={() => setHilfe(hilfe === "loesung" ? null : "loesung")}>{hilfe === "loesung" ? "Selbst versuchen" : "Lösung zeigen"}</button>
      </div>
    </div>
  );
}

function Loesung({ aufgabe }: { aufgabe: Spielaufgabe }) {
  const buehne = useRef<HTMLDivElement>(null);
  const bilder = useMemo(() => loesungsbilder(aufgabe), [aufgabe]);
  const ablauf = useAblauf(bilder, useImBlick(buehne));
  return (
    <div className="spielfeld">
      <div className="tischplatte" ref={buehne}><Spielbrett art="schach" steine={ablauf.bild.steine} zeige={ablauf.bild.zeige} ablage beschreibung={`Lösung: ${aufgabe.name}`} /></div>
      <div className="spielschritt">
        <p className="wieweit">{ablauf.nummer ? `Halbzug ${ablauf.nummer} von ${bilder.length - 1}` : "Die Stellung"}</p>
        <h4>{ablauf.bild.text ?? "So steht es am Anfang"}</h4>
        <Abspieler ablauf={ablauf} />
        <div className="blaettern-schritte">
          <button type="button" className="knopf still" disabled={ablauf.nummer === 0} onClick={() => ablauf.gehe(ablauf.nummer - 1)}>Zurück</button>
          <button type="button" className="knopf" disabled={ablauf.amEnde} onClick={() => ablauf.gehe(ablauf.nummer + 1)}>Nächster Zug</button>
        </div>
      </div>
    </div>
  );
}
