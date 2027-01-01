import { useMemo, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import type { Antrag, Antragsangaben, Wahlquelle } from "@/daten/werkstatt";
import { useDarstellungen } from "@/hooks/useBibliothek";
import { useKategorien } from "@/hooks/useKategorien";
import { ANDERE_ZEIT, mitProtokoll, passendeQuellen, pruefeAdresse, stichworte } from "@/lib/werkstatt";
import { useVorgaenge, useWahlquellen } from "@/neu/hooks/useWerkstatt";
import { Dateien } from "./Dateien";
import { Wahl } from "./Wahl";
import { Zeilenliste } from "./Zeilenliste";

export interface Schrittprops {
  v: Antrag;
  setze: (neu: Partial<Antragsangaben>) => void;
}

/** Die Titel aller Bände und aller beantragten Bücher, außer diesem. */
function useTitel(ausser: string): string[] {
  const { data: baende = [] } = useDarstellungen();
  const { data: vorgaenge = [] } = useVorgaenge();
  return [...new Set([...baende.map((b) => b.title), ...vorgaenge.filter((x) => x.id !== ausser && x.kind === "book" && x.status !== "draft").map((x) => x.title)])];
}

export function Thema({ v, setze, fehlt }: Schrittprops & { fehlt: boolean }) {
  const kategorien = useKategorien();
  const titel = useTitel(v.id);
  const suche = stichworte(v.title);
  const schonDa = titel.find((t) => suche.some((w) => stichworte(t).includes(w)));
  return (
    <>
      <h2>Worum soll es gehen?</h2>
      <div className="feld">
        <label htmlFor="thema">Thema</label>
        <input id="thema" value={v.title} maxLength={90} placeholder="z. B. Brotbacken im Mittelalter" aria-invalid={fehlt || undefined} aria-describedby={fehlt ? "themaf" : undefined} onChange={(e) => setze({ title: e.target.value })} />
        {fehlt && <p className="fehler" id="themaf" role="alert">Schreib kurz auf, worum es gehen soll. Ein paar Wörter genügen.</p>}
        {schonDa && <p className="merkzettel">Dazu gibt es schon „{schonDa}“. Wenn dir darin etwas fehlt, schreib es unten dazu.</p>}
      </div>
      <Wahl frage="Welche Zeit?" werte={[...kategorien.map((k): [string, string] => [k.value, k.label]), [ANDERE_ZEIT, "Andere Zeit"]]} wert={v.period} onWahl={(period) => setze({ period })} />
      <div className="feld">
        <label htmlFor="frage">Was möchtest du darüber wissen?</label>
        <textarea id="frage" rows={4} maxLength={4000} value={v.question} onChange={(e) => setze({ question: e.target.value })} placeholder="Ein paar Sätze oder Fragen, so wie sie dir einfallen" />
      </div>
    </>
  );
}

function Quellzeile({ q, an, onTipp }: { q: Wahlquelle; an: boolean; onTipp: () => void }) {
  return <li><button type="button" aria-pressed={an} onClick={onTipp}><i><Check aria-hidden strokeWidth={2.6} /></i><span>{q.titel}</span></button></li>;
}

const nachOrdnern = (quellen: Wahlquelle[]) => {
  const ordner = new Map<string, Wahlquelle[]>();
  for (const q of quellen) ordner.set(q.ordner, [...(ordner.get(q.ordner) ?? []), q]);
  return [...ordner];
};

export function Buecher({ v, setze }: Schrittprops) {
  const { data: quellen } = useWahlquellen();
  const [suche, setSuche] = useState("");
  const [offen, setOffen] = useState<string | null>(null);
  // Was beim Betreten gewählt war, bleibt oben stehen: Sonst spränge eine angetippte Zeile unter dem Finger weg.
  const [anfangs] = useState({ thema: `${v.title} ${v.question}`, gewaehlt: v.source_ids });
  const vorschlaege = useMemo(() => {
    const gewaehlt = (quellen ?? []).filter((q) => anfangs.gewaehlt.includes(q.id));
    return [...new Set([...gewaehlt, ...passendeQuellen(quellen ?? [], anfangs.thema, v.period)])];
  }, [quellen, anfangs, v.period]);
  const ordner = useMemo(
    () => nachOrdnern((quellen ?? []).filter((q) => !v.period || v.period === ANDERE_ZEIT || q.epoche === v.period)),
    [quellen, v.period],
  );
  const tipp = (id: string) => setze({ source_ids: v.source_ids.includes(id) ? v.source_ids.filter((x) => x !== id) : [...v.source_ids, id] });
  const zeile = (q: Wahlquelle) => <Quellzeile key={q.id} q={q} an={v.source_ids.includes(q.id)} onTipp={() => tipp(q.id)} />;
  const wort = suche.trim().toLowerCase();
  const treffer = wort.length > 1 ? (quellen ?? []).filter((q) => `${q.titel} ${q.inhalt} ${q.ordner}`.toLowerCase().includes(wort)) : null;
  return (
    <>
      <h2>Welche Bücher gehören dazu?</h2>
      <p className="lead">Tippe an, was aus unserer Quellensammlung zu deinem Thema passt. Du kannst auch weitergehen, wir suchen selbst noch einmal.</p>
      <label className="suchfeld">
        <Search aria-hidden strokeWidth={1.7} />
        <span className="sr-only">In der Quellensammlung suchen</span>
        <input type="search" value={suche} placeholder="In der Quellensammlung suchen" onChange={(e) => setSuche(e.target.value)} />
      </label>
      {treffer ? (
        treffer.length ? <ul className="quellwahl">{treffer.map(zeile)}</ul> : <p className="nichts-da">Dazu steht nichts in der Sammlung. Trag das Buch unten ein.</p>
      ) : (
        <>
          {vorschlaege.length > 0 && <><h3>Passt vermutlich</h3><ul className="quellwahl">{vorschlaege.map(zeile)}</ul></>}
          {ordner.length > 0 && <h3>Nach Ordnern</h3>}
          <ul className="nachordner">
            {ordner.map(([name, darin]) => {
              const auf = offen === name;
              const gewaehlt = darin.filter((q) => v.source_ids.includes(q.id)).length;
              return (
                <li key={name}>
                  <button type="button" aria-expanded={auf} onClick={() => setOffen(auf ? null : name)}>
                    <b>{name}</b><small>{gewaehlt ? `${gewaehlt} von ${darin.length} gewählt` : darin.length}</small><ChevronDown aria-hidden strokeWidth={1.7} />
                  </button>
                  {auf && <ul className="quellwahl">{darin.map(zeile)}</ul>}
                </li>
              );
            })}
          </ul>
        </>
      )}
      <Zeilenliste label="Kennst du ein Buch, das hier fehlt?" platzhalter="Titel, wenn du magst mit Verfasser" werte={v.wanted_sources} onWechsel={(wanted_sources) => setze({ wanted_sources })} />
    </>
  );
}

const SAMMLUNGEN = [
  ["OneNote", "Öffne den Abschnitt und wähle Datei, Exportieren, PDF. Das PDF lädst du oben hoch."],
  ["Pinterest", "Füge den Link zur Pinnwand oben ein. Geheime Pinnwände können wir nicht öffnen: Speichere die Bilder und lade sie hoch."],
  ["Discord", "In euren Discord kommen wir nicht hinein. Speichere die Bilder und kopiere wichtige Beiträge in eine Textdatei."],
];

function Internetseiten({ v, setze, label }: Schrittprops & { label: string }) {
  return <Zeilenliste art="url" label={label} platzhalter="Adresse einfügen" werte={v.links} onWechsel={(links) => setze({ links: links.map(mitProtokoll) })} pruefe={pruefeAdresse} />;
}

export function Gesammeltes({ v, setze }: Schrittprops) {
  return (
    <>
      <h2>Was hast du selbst gesammelt?</h2>
      <p className="lead">Alles hilft, auch ungeordnet.</p>
      <Dateien antrag={v} />
      <Internetseiten v={v} setze={setze} label="Internetseiten" />
      <div className="hilfen">
        {SAMMLUNGEN.map(([name, text]) => <details key={name}><summary>So geht es aus {name}<ChevronDown aria-hidden strokeWidth={1.7} /></summary><p>{text}</p></details>)}
      </div>
    </>
  );
}

export function Wuensche({ v, setze }: Schrittprops) {
  return (
    <>
      <h2>Was wünschst du dir noch?</h2>
      <Zeilenliste label="Was sollen wir in 3D zeigen?" platzhalter="z. B. Backtrog" werte={v.models} onWechsel={(models) => setze({ models })} />
      <p className="lead">3D geht gut bei festen Dingen wie Werkzeug, Gefäßen und Möbeln. Gib Maße dazu, wenn du sie kennst.</p>
      <div className="feld">
        <label htmlFor="notiz">Was ist dir sonst wichtig?</label>
        <textarea id="notiz" rows={4} maxLength={4000} value={v.note} placeholder="z. B. wofür du das Buch brauchst und bis wann" onChange={(e) => setze({ note: e.target.value })} />
      </div>
    </>
  );
}

/** Ein 3D-Objekt zu wünschen passt auf eine Seite. */
export function Objektwunsch({ v, setze, fehlt }: Schrittprops & { fehlt: boolean }) {
  const titel = useTitel(v.id);
  return (
    <>
      <div className="feld">
        <label htmlFor="thema">Was sollen wir nachbauen?</label>
        <input id="thema" value={v.title} maxLength={90} placeholder="z. B. Öllampe aus Ton" aria-invalid={fehlt || undefined} onChange={(e) => setze({ title: e.target.value })} />
        {fehlt && <p className="fehler" role="alert">Schreib kurz auf, um welches Stück es geht.</p>}
      </div>
      <Dateien antrag={v} nurBilder />
      <div className="feld">
        <label htmlFor="masse">Maße, soweit du sie kennst</label>
        <input id="masse" value={v.measures} maxLength={300} placeholder="z. B. 12 cm hoch, 9 cm breit" onChange={(e) => setze({ measures: e.target.value })} />
      </div>
      <div className="feld">
        <label htmlFor="band">Zu welchem Buch gehört es?</label>
        <select id="band" value={v.belongs_to} onChange={(e) => setze({ belongs_to: e.target.value })}>
          <option value="">Weiß ich nicht</option>
          {[...new Set([...titel, ...(v.belongs_to ? [v.belongs_to] : [])])].map((t) => <option key={t}>{t}</option>)}
        </select>
      </div>
      <Internetseiten v={v} setze={setze} label="Internetseite mit Bildern oder Maßen" />
      <div className="feld">
        <label htmlFor="notiz">Was ist dir wichtig?</label>
        <textarea id="notiz" rows={3} maxLength={4000} value={v.note} onChange={(e) => setze({ note: e.target.value })} />
      </div>
    </>
  );
}
