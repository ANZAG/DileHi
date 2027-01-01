import { useRef, useState } from "react";
import { File as DateiBild, ImagePlus, Loader2, X } from "lucide-react";
import type { Antrag, Antragsdatei } from "@/daten/werkstatt";
import { useAuth } from "@/hooks/useAuth";
import { BILDARTEN, DATEIARTEN, HERKUNFT, PERSONEN, dateigroesse, hatVorschau, istBild, warumNicht } from "@/lib/werkstatt";
import { useDateiBeilegen, useDateiHerausnehmen, useDateienBeschreiben, useVorschaubilder } from "@/neu/hooks/useWerkstatt";
import { Wahl } from "./Wahl";

/**
 * Dateien zu einem Antrag. Sie laden sofort hoch. Zu Bildern werden Herkunft
 * und abgebildete Personen einmal für alle gefragt, auf Wunsch einzeln.
 */
export function Dateien({ antrag, nurBilder }: { antrag: Antrag; nurBilder?: boolean }) {
  const { user } = useAuth();
  const beilegen = useDateiBeilegen();
  const beschreiben = useDateienBeschreiben();
  const herausnehmen = useDateiHerausnehmen();
  const feld = useRef<HTMLInputElement>(null);
  const [meldungen, setMeldungen] = useState<string[]>([]);
  const [laden, setLaden] = useState<string[]>([]);
  const [einzeln, setEinzeln] = useState(false);
  const [zieht, setZieht] = useState(false);
  const dateien = antrag.dateien.filter((d) => !d.note_id);
  const bilder = dateien.filter((d) => d.is_image);
  const { data: vorschau = {} } = useVorschaubilder(dateien.filter(hatVorschau).map((d) => d.path));

  const nimm = async (liste: FileList | null) => {
    if (!user || !liste?.length) return;
    const neue = [...liste].map((datei) => ({ datei, schlecht: warumNicht(datei) }));
    setMeldungen(neue.flatMap((n) => n.schlecht ?? []));
    const gute = neue.filter((n) => !n.schlecht).map((n) => n.datei);
    setLaden((l) => [...l, ...gute.map((d) => d.name)]);
    // Neue Bilder übernehmen, was schon für alle beantwortet ist.
    const vorbild = einzeln ? undefined : bilder[0];
    // Nacheinander, damit ein Handy mit vielen Fotos nicht ins Stocken gerät.
    for (const datei of gute) {
      const bild = istBild(datei.name);
      await beilegen.mutateAsync({ antrag: antrag.id, mitglied: user.id, datei, bild, herkunft: bild ? vorbild?.origin : null, personen: bild ? vorbild?.people : null }).catch(() => undefined);
      setLaden((l) => l.filter((_, i) => i !== l.indexOf(datei.name)));
    }
  };
  const fragen = (ids: string[], d: Antragsdatei) => (
    <div className="bildfragen">
      <Wahl frage={ids.length > 1 ? "Woher sind die Bilder?" : "Woher ist das Bild?"} werte={HERKUNFT} wert={d.origin} onWahl={(origin) => beschreiben.mutate({ ids, origin })} />
      <Wahl frage="Ist jemand darauf zu erkennen?" werte={PERSONEN} wert={d.people} onWahl={(people) => beschreiben.mutate({ ids, people })} />
    </div>
  );
  return (
    <div className="dateien">
      <input ref={feld} type="file" multiple hidden accept={nurBilder ? BILDARTEN : DATEIARTEN} onChange={(e) => { void nimm(e.target.files); e.target.value = ""; }} />
      <button
        type="button"
        className={`ablegen ${zieht ? "zieht" : ""}`}
        onClick={() => feld.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setZieht(true); }}
        onDragLeave={() => setZieht(false)}
        onDrop={(e) => { e.preventDefault(); setZieht(false); void nimm(e.dataTransfer.files); }}
      >
        <ImagePlus aria-hidden strokeWidth={1.7} />
        <span><b>{nurBilder ? "Fotos auswählen" : "Bilder und Dateien auswählen"}</b><small>{nurBilder ? "Am besten von mehreren Seiten" : "Fotos, Word, Text oder PDF"}</small></span>
      </button>
      {meldungen.map((m) => <p key={m} className="fehler" role="alert">{m}</p>)}
      {dateien.length + laden.length > 0 && (
        <ul className="dateiliste">
          {dateien.map((d) => (
            <li key={d.id}>
              {vorschau[d.path] ? <img src={vorschau[d.path]} alt="" /> : <i><DateiBild aria-hidden strokeWidth={1.7} /></i>}
              <span className="was"><b>{d.name}</b><small>{dateigroesse(d.size)}</small></span>
              <button type="button" className="entfernen" aria-label={`${d.name} entfernen`} disabled={herausnehmen.isPending} onClick={() => herausnehmen.mutate(d)}><X aria-hidden strokeWidth={1.7} /></button>
              {einzeln && d.is_image && fragen([d.id], d)}
            </li>
          ))}
          {laden.map((name, i) => (
            <li key={`${name}${i}`}><i><Loader2 className="animate-spin" aria-hidden strokeWidth={1.7} /></i><span className="was"><b>{name}</b><small role="status">Wird hochgeladen</small></span></li>
          ))}
        </ul>
      )}
      {bilder.length > 0 && !einzeln && fragen(bilder.map((b) => b.id), bilder[0])}
      {bilder.length > 1 && !einzeln && <button type="button" className="leise-knopf" onClick={() => setEinzeln(true)}>Für jedes Bild einzeln angeben</button>}
      {bilder.some((b) => b.origin === "other" || b.origin === "unknown") && <p className="merkzettel">Fremde Bilder nutzen wir zum Nachlesen. Ins Buch kommen sie nur, wenn die Rechte geklärt sind.</p>}
      {bilder.some((b) => b.people === "open") && <p className="merkzettel">Bilder mit Personen kommen erst ins Buch, wenn alle zugestimmt haben.</p>}
    </div>
  );
}
