import { useState, type FormEvent, type ReactNode } from "react";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { nachMuster } from "@/lib/datumsmuster";
import { CalendarDays, Check, Minus, Plus, Trash2, UserPlus, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import HalteKnopf from "@/components/ui/HalteKnopf";
import { Abschnitt } from "@/neu/components/anmeldung/Dashboard";
import type { Mithilfe } from "./usePlanung";
import type { Aufgabe } from "./planung";

export interface Mitglied { id: string; display_name: string }

export const kuerzel = (name: string) => name.split(/\s+/).map((t) => t[0]).join("").slice(0, 2).toUpperCase();

export const tagImMonat = (tag: string) => nachMuster(tag, "d. MMMM");

/** Zeigt, wer zuständig ist; angetippt lässt sich jemand wählen oder die Sache selbst übernehmen. */
export function Zustaendig({ wer, mitglieder, ich, onWahl, wofuer, leer = "Wer übernimmt?", ichText = "Ich übernehme das", nurBild, nurIch }: {
  wer?: string;
  mitglieder: Mitglied[];
  ich?: string;
  /** Ohne Angabe nur Anzeige. */
  onWahl?: (id: string | undefined) => void;
  /** Für die Vorlesesoftware, z. B. „Küche“. */
  wofuer: string;
  leer?: string;
  /** Beschriftung des Knopfs, mit dem man sich selbst einträgt. */
  ichText?: string;
  /** Ohne Namen, wo wenig Platz ist. */
  nurBild?: boolean;
  /** Man kann nur sich selbst eintragen und wieder austragen. */
  nurIch?: boolean;
}) {
  const [offen, setOffen] = useState(false);
  const name = mitglieder.find((m) => m.id === wer)?.display_name;
  const bild = <><i aria-hidden>{name ? kuerzel(name) : <UserPlus size={17} strokeWidth={1.8} />}</i>{!nurBild && <span>{name ?? leer}</span>}</>;
  const klasse = `zustaendig${name ? "" : " niemand"}`;
  if (!onWahl || (nurIch && wer && wer !== ich)) return name ? <span className={klasse}>{bild}</span> : null;
  const waehle = (id: string | undefined) => { setOffen(false); onWahl(id); };
  return (
    <Popover open={offen} onOpenChange={setOffen}>
      <PopoverTrigger asChild>
        <button type="button" className={klasse} aria-label={`${wofuer}: ${name ? `zuständig ist ${name}, ändern` : "noch niemand zuständig, jemanden wählen"}`}>{bild}</button>
      </PopoverTrigger>
      <PopoverContent align="end" className="werwahl" aria-label={`Zuständig für ${wofuer}`}>
        {ich && wer !== ich && <button type="button" className="knopf" onClick={() => waehle(ich)}>{ichText}</button>}
        {!nurIch && <ul>
          {mitglieder.map((m) => (
            <li key={m.id}>
              <button type="button" aria-pressed={m.id === wer} onClick={() => waehle(m.id)}><i aria-hidden>{kuerzel(m.display_name)}</i>{m.display_name}{m.id === wer && <Check size={18} aria-hidden />}</button>
            </li>
          ))}
        </ul>}
        {wer && <button type="button" className="austragen" onClick={() => waehle(undefined)}><X size={18} aria-hidden /> Wieder austragen</button>}
      </PopoverContent>
    </Popover>
  );
}

/** Zahl mit Minus und Plus; größere Zahlen tippt man direkt ins Feld. */
export function Zaehler({ was, wert, onChange, sperre }: { was: string; wert?: number; onChange: (n: number) => void; sperre?: boolean }) {
  return (
    <div className="stufen zaehler" role="group" aria-label={was}>
      <span>{was}</span>
      {!sperre && <button type="button" className="rund" aria-label={`${was}: eins weniger`} disabled={!wert} onClick={() => onChange((wert ?? 0) - 1)}><Minus size={18} /></button>}
      {sperre ? <output>{wert ?? "–"}</output> : <input inputMode="numeric" aria-label={was} value={wert ?? ""} placeholder="–" onChange={(e) => /^\d{0,3}$/.test(e.target.value) && onChange(Number(e.target.value))} />}
      {!sperre && <button type="button" className="rund" aria-label={`${was}: eins mehr`} onClick={() => onChange((wert ?? 0) + 1)}><Plus size={18} /></button>}
    </div>
  );
}

/**
 * Zeile einer Liste, die sich löschen lässt: Der Papierkorb tauscht den Inhalt
 * gegen einen Knopf, der gehalten werden muss.
 *
 * @param children Bekommt den Papierkorb für die richtige Stelle in der Zeile.
 */
export function Loeschzeile({ was, onWeg, className, children }: { was: string; onWeg?: () => void; className?: string; children: (papierkorb: ReactNode) => ReactNode }) {
  const [fragt, setFragt] = useState(false);
  if (fragt) {
    return (
      <li className="loeschzeile">
        <HalteKnopf was="Ja, löschen" onGehalten={() => onWeg?.()} />
        <button type="button" className="rund" aria-label="Doch nicht löschen" onClick={() => setFragt(false)}><X size={19} /></button>
      </li>
    );
  }
  return <li className={className}>{children(onWeg && <button type="button" className="rund" aria-label={`„${was}“ löschen`} onClick={() => setFragt(true)}><Trash2 size={18} /></button>)}</li>;
}

const faellig = (bis: string) => {
  const tage = differenceInCalendarDays(parseISO(bis), new Date());
  return tage < 0 ? "überfällig" : tage === 0 ? "heute" : tage === 1 ? "morgen" : `bis ${tagImMonat(bis)}`;
};

/** Kreis zum Abhaken; ohne `onTipp` zeigt er nur, ob etwas erledigt ist. */
export function Haken({ an, was, onTipp }: { an?: boolean; was: string; onTipp?: () => void }) {
  return <button disabled={!onTipp} type="button" role="checkbox" aria-checked={!!an} aria-label={was} className="aufgabenhaken" onClick={onTipp}><Check size={18} strokeWidth={2.4} aria-hidden /></button>;
}

interface AufgabenProps {
  bereich: string;
  alle: Aufgabe[];
  /** Ohne Angabe lässt sich nur übernehmen, was frei ist, und abhaken, was man übernommen hat. */
  onChange?: (alle: Aufgabe[]) => void;
  mithilfe: Mithilfe;
  mitglieder: Mitglied[];
  ich?: string;
}

/** Was zu einem Punkt noch zu tun ist: abhaken, jemanden eintragen, einen Termin setzen. */
export function Aufgaben({ bereich, alle, onChange, mithilfe, mitglieder, ich }: AufgabenProps) {
  const [neu, setNeu] = useState("");
  const [weg, setWeg] = useState<string | null>(null);
  const hier = alle.filter((a) => a.bereich === bereich);
  if (!onChange && hier.length === 0) return null;
  const aendere = (id: string, was: Partial<Aufgabe>) => onChange?.(alle.map((a) => (a.id === id ? { ...a, ...was } : a)));
  const dazu = (e: FormEvent) => {
    e.preventDefault();
    if (!neu.trim()) return;
    onChange?.([...alle, { id: crypto.randomUUID(), bereich, text: neu.trim() }]);
    setNeu("");
  };
  return (
    <Abschnitt titel="Zu erledigen">
      <ul className="aufgaben">
        {hier.map((a) => (
          <li key={a.id} className={a.fertig ? "fertig" : ""}>
            {weg !== a.id && (onChange || (ich && a.wer === ich)
              ? <Haken an={a.fertig} was={a.text} onTipp={() => (onChange ? aendere(a.id, { fertig: !a.fertig }) : mithilfe.hake("task", a.id, "fertig", !a.fertig))} />
              : <Haken an={a.fertig} was={a.text} />)}
            {weg === a.id ? (
              <>
                <HalteKnopf was="Ja, löschen" onGehalten={() => { setWeg(null); onChange?.(alle.filter((x) => x.id !== a.id)); }} />
                <button type="button" className="rund" aria-label="Doch nicht löschen" onClick={() => setWeg(null)}><X size={19} /></button>
              </>
            ) : (
              <>
                <p>{a.text}</p>
                {onChange && !a.fertig && (
                  <label className={`terminwahl${a.bis ? "" : " leer"}`}>
                    <CalendarDays size={18} strokeWidth={1.8} aria-hidden /><span>{a.bis ? faellig(a.bis) : "Termin"}</span>
                    <input type="date" aria-label={`Termin für „${a.text}“`} value={a.bis ?? ""} onClick={(e) => e.currentTarget.showPicker?.()} onChange={(e) => aendere(a.id, { bis: e.target.value || undefined })} />
                  </label>
                )}
                {!a.fertig && <Zustaendig nurBild wer={a.wer} mitglieder={mitglieder} ich={ich} wofuer={a.text} nurIch={!onChange}
                  onWahl={(wer) => (onChange ? aendere(a.id, { wer }) : mithilfe.uebernimm("task", a.id, !!wer))} />}
                {onChange && <button type="button" className="rund" aria-label={`„${a.text}“ löschen`} onClick={() => setWeg(a.id)}><Trash2 size={18} /></button>}
              </>
            )}
          </li>
        ))}
      </ul>
      {onChange && (
        <form className="aufgabe-neu" onSubmit={dazu}>
          <input value={neu} onChange={(e) => setNeu(e.target.value)} aria-label="Neue Aufgabe" placeholder="Was ist noch zu tun?" />
          <button type="submit" className="rund" aria-label="Aufgabe hinzufügen" disabled={!neu.trim()}><Plus size={20} /></button>
        </form>
      )}
    </Abschnitt>
  );
}

/** Die nächsten Aufgaben mit Termin über alle Punkte; steht schwarz oben auf der Planung. */
export function AlsNaechstes({ aufgaben, nameVon, mitglieder, onFertig, oeffne }: {
  aufgaben: Aufgabe[];
  nameVon: (bereich: string) => string;
  mitglieder: Mitglied[];
  /** Womit sich eine Aufgabe abhaken lässt; `undefined`, wo man es nicht darf. */
  onFertig: (a: Aufgabe) => (() => void) | undefined;
  oeffne: (bereich: string) => void;
}): ReactNode {
  return (
    <section className="alsnaechstes">
      <h2>Als Nächstes</h2>
      {aufgaben.length === 0 ? <p>Gerade ist nichts mit Termin offen.</p> : (
        <ul>
          {aufgaben.map((a) => {
            const wer = mitglieder.find((m) => m.id === a.wer)?.display_name;
            return (
              <li key={a.id}>
                <Haken was={a.text} onTipp={onFertig(a)} />
                <button type="button" onClick={() => oeffne(a.bereich)}><b>{a.text}</b><small>{[faellig(a.bis!), wer ?? nameVon(a.bereich)].join(", ")}</small></button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
