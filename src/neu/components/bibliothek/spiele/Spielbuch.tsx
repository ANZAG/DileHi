import { useState } from "react";
import { Link } from "react-router-dom";
import { Printer } from "lucide-react";
import { Text } from "@/components/bibliothek/Bausteine";
import { BRETTSPIELE, istBrettspiel, istWuerfelspiel } from "@/lib/spiele";
import type { Spielanleitung } from "@/lib/spiele/anleitung";
import { Angaben, Auswahl } from "../Modellschau";
import { Anleitung } from "./Anleitung";
import { Aufgaben } from "./Aufgaben";
import { Figurenschule } from "./Figurenschule";
import { Partie } from "./Partie";
import { Wuerfelpartie } from "./Wuerfelpartie";

type Reiter = "anleitung" | "figuren" | "aufgaben" | "spielen";

/**
 * Ein Spiel zum Lernen und Ausprobieren: die Anleitung zum Zusehen, dann das
 * Brett zum Selberspielen und die Blätter zum Drucken.
 */
export function Spielbuch({ spiele, kapitel, nummern }: { spiele: Spielanleitung[]; kapitel: string; nummern: ReadonlyMap<string, number> }) {
  const [spiel, setSpiel] = useState(spiele[0]);
  const [reiter, setReiter] = useState<Reiter>("anleitung");
  const [regeln, setRegeln] = useState(spiel?.regeln);
  if (!spiel) return null;
  const waehle = (neu: Spielanleitung) => { setSpiel(neu); setRegeln(neu.regeln); setReiter("anleitung"); };
  const spielbar = [{ name: spiel.name, regeln: spiel.regeln }, ...(spiel.varianten ?? [])].filter((v) => istBrettspiel(v.regeln) || istWuerfelspiel(v.regeln));
  const gespielt = spielbar.find((v) => v.regeln === regeln) ?? spielbar[0];
  const reiterliste: { wert: Reiter; text: string }[] = [
    { wert: "anleitung", text: "So geht’s" },
    ...(spiel.figuren?.length ? [{ wert: "figuren" as const, text: "Die Figuren" }] : []),
    ...(spielbar.length ? [{ wert: "spielen" as const, text: "Selbst spielen" }] : []),
    ...(spiel.aufgaben?.length ? [{ wert: "aufgaben" as const, text: "Rätsel" }] : []),
  ];
  return (
    <section className="spielbuch" aria-label={spiel.name}>
      {spiele.length > 1 && <Auswahl name="Spiel" className="pillen" eintraege={spiele.map((s) => ({ wert: s, text: s.name }))} gewaehlt={spiel} waehle={waehle} />}
      <div className="spielkopf">
        <Text inhalt={spiel.text} lesetext nummern={nummern} className="vorspann" />
        {spiel.angaben && <Angaben angaben={spiel.angaben} nummern={nummern} />}
      </div>
      <div className="spielreiter">
        <Auswahl name="Ansicht" className="wahlband" eintraege={reiterliste} gewaehlt={reiter} waehle={setReiter} />
        <Link className="abspielen" to={`/intern/bibliothek/spiel/${kapitel}/${spiel.id}`}><Printer aria-hidden /> Zum Ausdrucken</Link>
      </div>
      {reiter === "anleitung" && <Anleitung key={spiel.id} spiel={spiel} nummern={nummern} />}
      {reiter === "figuren" && spiel.figuren && <Figurenschule figuren={spiel.figuren} nummern={nummern} />}
      {reiter === "aufgaben" && spiel.aufgaben && <Aufgaben aufgaben={spiel.aufgaben} nummern={nummern} />}
      {reiter === "spielen" && gespielt && (
        <>
          {spielbar.length > 1 && <Auswahl name="Fassung" className="pillen fassungen" eintraege={spielbar.map((v) => ({ wert: v.regeln, text: v.name }))} gewaehlt={gespielt.regeln} waehle={setRegeln} />}
          {istBrettspiel(gespielt.regeln) && <Partie key={gespielt.regeln} spiel={BRETTSPIELE[gespielt.regeln]} regeln={gespielt.regeln} name={gespielt.name} />}
          {istWuerfelspiel(gespielt.regeln) && <Wuerfelpartie key={gespielt.regeln} art={gespielt.regeln} name={gespielt.name} />}
        </>
      )}
      {spiel.ziel && reiter === "anleitung" && <p className="spielziel"><b>So gewinnst du:</b> {spiel.ziel}</p>}
      {(spiel.varianten?.length || spiel.herkunft) && (
        <div className="spielmehr">
          {!!spiel.varianten?.length && <details><summary>Andere Fassungen</summary><dl>{spiel.varianten.map((v) => <div key={v.name}><dt>{v.name}</dt><dd><Text inhalt={v.text} lesetext nummern={nummern} /></dd></div>)}</dl></details>}
          {spiel.herkunft && <details><summary>Woher wir die Regeln haben</summary><Angaben angaben={spiel.herkunft} nummern={nummern} /></details>}
        </div>
      )}
    </section>
  );
}
