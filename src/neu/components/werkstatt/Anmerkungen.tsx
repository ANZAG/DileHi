import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Check, MessageSquarePlus, Paperclip, Trash2 } from "lucide-react";
import type { Anmerkung, Antragsdatei } from "@/daten/werkstatt";
import { useDateiOeffnen } from "@/hooks/useDateiOeffnen";
import { DATEIARTEN, anriss, warumNicht } from "@/lib/werkstatt";

/** Das Feld für eine neue Anmerkung, auf Wunsch mit einer Datei. */
export function Schreiben({ zurStelle, laeuft, onFertig, onAbbruch }: { zurStelle: boolean; laeuft: boolean; onFertig: (text: string, datei?: File) => void; onAbbruch: () => void }) {
  const [text, setText] = useState("");
  const [datei, setDatei] = useState<File>();
  const [fehler, setFehler] = useState<string | null>(null);
  const feld = useRef<HTMLTextAreaElement>(null);
  const wahl = useRef<HTMLInputElement>(null);
  useEffect(() => {
    feld.current?.focus();
    feld.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, []);
  const nimm = (neu: File | undefined) => {
    const schlecht = neu ? warumNicht(neu) : null;
    setFehler(schlecht);
    if (neu && !schlecht) setDatei(neu);
  };
  return (
    <div className="schreiben">
      <textarea ref={feld} rows={3} maxLength={4000} value={text} aria-label={zurStelle ? "Anmerkung zu dieser Stelle" : "Anmerkung zum Kapitel"} placeholder="Was stimmt nicht, was fehlt?" onChange={(e) => setText(e.target.value)} />
      {fehler && <p className="fehler" role="alert">{fehler}</p>}
      <div>
        <button type="button" className="knopf" disabled={!text.trim() || laeuft} onClick={() => onFertig(text.trim(), datei)}>Anmerken</button>
        <button type="button" className="leise-knopf" onClick={onAbbruch}>Abbrechen</button>
        <input ref={wahl} type="file" hidden accept={DATEIARTEN} onChange={(e) => { nimm(e.target.files?.[0]); e.target.value = ""; }} />
        <button type="button" className="leise-knopf beilage" onClick={() => wahl.current?.click()}><Paperclip aria-hidden strokeWidth={1.7} />{datei?.name ?? "Bild oder Datei"}</button>
      </div>
    </div>
  );
}

/** Eine Anmerkung, darunter die Antwort aus der Werkstatt. */
export function Notiz({ a, dateien, mitStelle, onWeg }: {
  a: Anmerkung;
  dateien: Antragsdatei[];
  /** Nennt die Stelle, wenn sie im Kapitel nicht mehr zu finden ist. */
  mitStelle?: boolean;
  /** Fehlt, wenn die Anmerkung von jemand anderem ist. */
  onWeg?: () => void;
}) {
  const oeffne = useDateiOeffnen();
  return (
    <div className="notiz">
      <div>
        {mitStelle && a.passage && <small>Zu „{anriss(a.passage)}“</small>}
        <p>{a.body}</p>
        {dateien.map((d) => <button key={d.id} type="button" className="leise-knopf" onClick={() => void oeffne("library-requests", d.path)}><Paperclip aria-hidden strokeWidth={1.7} />{d.name}</button>)}
        {a.reply && <small><Check aria-hidden strokeWidth={2.4} />{a.reply}</small>}
      </div>
      {onWeg && a.reply === null && <button type="button" className="entfernen" aria-label="Anmerkung löschen" onClick={onWeg}><Trash2 aria-hidden strokeWidth={1.7} /></button>}
    </div>
  );
}

/** Was selbst auf einen Tipp wartet; dort soll keine Anmerkung aufgehen. */
const BEDIENBAR = "a,button,input,select,label,summary,[role=button],[role=slider],canvas";

/** Ein Block des Kapitels, der sich antippen und anmerken lässt. */
export function Lesestelle({ aktiv, onTipp, notizen, children }: { aktiv: boolean; onTipp: () => void; notizen: ReactNode; children: ReactNode }) {
  const tipp = (e: MouseEvent) => {
    // Wer Text markiert, will ihn kopieren und nichts anmerken.
    if ((e.target as Element).closest(BEDIENBAR) || getSelection()?.toString()) return;
    onTipp();
  };
  return (
    <div className={`lesestelle ${aktiv ? "aktiv" : ""}`}>
      {/* Mit der Tastatur führt der Knopf darin zum selben Feld. */}
      <div className="inhalt-stelle" onClick={tipp}>
        {children}
        <button type="button" className="anmerken" aria-label="Zu dieser Stelle etwas anmerken" onClick={onTipp}><MessageSquarePlus aria-hidden strokeWidth={1.7} /></button>
      </div>
      {notizen}
    </div>
  );
}
