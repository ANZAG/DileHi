import { Fragment, type ReactNode } from "react";
import type { Antrag } from "@/daten/werkstatt";
import { useDateiOeffnen } from "@/hooks/useDateiOeffnen";
import { useKategorien } from "@/hooks/useKategorien";
import { ANDERE_ZEIT, HERKUNFT, PERSONEN, mitProtokoll, ohneProtokoll, pruefeAdresse } from "@/lib/werkstatt";
import { useWahlquellen } from "@/neu/hooks/useWerkstatt";

const reihe = (teile: ReactNode[]): ReactNode => teile.length ? teile.map((t, i) => <Fragment key={i}>{i > 0 && ", "}{t}</Fragment>) : null;
const beschriftung = <T extends string>(werte: [T, string][], wert: T | null) => werte.find(([k]) => k === wert)?.[1];

/** Was im Antrag steht, zeilenweise; mit `onAendern` führt jede Zeile zurück zu ihrem Schritt. */
export function Antragsinhalt({ v, onAendern }: { v: Antrag; onAendern?: (schritt: number) => void }) {
  const { data: quellen = [] } = useWahlquellen();
  const kategorien = useKategorien();
  const oeffne = useDateiOeffnen();
  const zeit = v.period === ANDERE_ZEIT ? "andere Zeit" : kategorien.find((k) => k.value === v.period)?.label;
  const adressen = reihe(v.links.map((l) => (pruefeAdresse(l) ? l : <a key={l} href={mitProtokoll(l)} target="_blank" rel="noreferrer">{ohneProtokoll(l)}</a>)));
  const dateien = reihe(v.dateien.filter((d) => !d.note_id).map((d) => {
    const angaben = [beschriftung(HERKUNFT, d.origin), d.people && d.people !== "none" && `Personen: ${beschriftung(PERSONEN, d.people)}`].filter(Boolean).join(", ");
    return <span key={d.id}><button type="button" onClick={() => void oeffne("library-requests", d.path)}>{d.name}</button>{!onAendern && angaben && ` (${angaben})`}</span>;
  }));
  const zeilen: [string, ReactNode, number][] = v.kind === "book" ? [
    ["Thema", [v.title, zeit].filter(Boolean).join(", "), 0],
    ["Fragen", v.question, 0],
    ["Bücher", reihe(v.source_ids.map((id) => quellen.find((q) => q.id === id)?.titel).filter(Boolean)), 1],
    ["Fehlt in der Sammlung", v.wanted_sources.join(", "), 1],
    ["Dateien", dateien, 2],
    ["Internetseiten", adressen, 2],
    ["In 3D", v.models.join(", "), 3],
    ["Sonst wichtig", v.note, 3],
  ] : [
    ["Wunsch", v.question || v.title, 0], ["Maße", v.measures, 0], ["Gehört zu", v.belongs_to, 0], ["Fotos", dateien, 0], ["Vorlagen", adressen, 0], ["Dazu", v.note, 0],
  ];
  return (
    <dl className="inhalt-antrag">
      {zeilen.filter(([, wert]) => wert).map(([name, wert, schritt]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{wert}</dd>
          {onAendern && <button type="button" onClick={() => onAendern(schritt)} aria-label={`${name} ändern`}>Ändern</button>}
        </div>
      ))}
    </dl>
  );
}
