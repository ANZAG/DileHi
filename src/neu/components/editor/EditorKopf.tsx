import { createContext, useContext, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { createUsePuck, type Data } from "@puckeditor/core";
import { ChevronLeft, MoreHorizontal, PanelLeft, PanelRight, Pencil, Redo2, Undo2, type LucideIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const usePuck = createUsePuck();

/** Eine Sicherung in der Kopfzeile; sie bekommt den Stand, der gerade im Baukasten steht. */
export interface Sicherung {
  name: string;
  /** Kürzere Aufschrift für das Handy. */
  kurz?: string;
  tour?: string;
  gesperrt?: boolean;
  tun: (daten: Data) => void;
}

/** Eine seltenere Aufgabe im Menü „Weitere“. */
export interface Aufgabe {
  name: string;
  Zeichen: LucideIcon;
  gesperrt?: boolean;
  rot?: boolean;
  /** Öffnet eine Adresse in einem neuen Fenster, statt etwas zu tun. */
  adresse?: string;
  tun?: () => void;
}

/** Was die Kopfzeile des Baukastens zeigt. */
export interface KopfAngaben {
  zurueck: string;
  titel: string;
  stand: string;
  /** Felder zum Titel; mit ihnen lässt sich der Titel anklicken. */
  felder?: ReactNode;
  sichern: Sicherung;
  hauptknopf: Sicherung;
  aufgaben: Aufgabe[];
}

const Angaben = createContext<KopfAngaben | null>(null);

/** Reicht die Angaben an die Kopfzeile durch, die Puck selbst zeichnet. */
export const KopfAngabenGeber = Angaben.Provider;

function Menue({ aufgaben }: { aufgaben: Aufgabe[] }) {
  const [offen, setOffen] = useState(false);
  if (aufgaben.length === 0) return null;
  return (
    <Popover open={offen} onOpenChange={setOffen}>
      <PopoverTrigger className="kopfknopf mehrknopf" aria-label="Weitere Aufgaben"><MoreHorizontal /></PopoverTrigger>
      <PopoverContent align="end" className="themamenue">
        {aufgaben.map(({ name, Zeichen, gesperrt, rot, adresse, tun }) => adresse ? (
          <a key={name} href={adresse} target="_blank" rel="noreferrer" onClick={() => setOffen(false)}><Zeichen /> {name}</a>
        ) : (
          <button key={name} type="button" className={rot ? "rot" : undefined} disabled={gesperrt} onClick={() => { setOffen(false); tun?.(); }}>
            <Zeichen /> {name}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

function Kopfzeile() {
  const angaben = useContext(Angaben);
  const daten = usePuck((s) => s.appState.data);
  const ui = usePuck((s) => s.appState.ui);
  const verlauf = usePuck((s) => s.history);
  const dispatch = usePuck((s) => s.dispatch);
  if (!angaben) return null;
  const { zurueck, titel, stand, felder, sichern, hauptknopf, aufgaben } = angaben;

  return (
    <header className="editorkopf">
      <Link to={zurueck} className="kopfknopf" aria-label="Zurück zur Seitenliste"><ChevronLeft /></Link>
      <div className="wovon">
        {felder ? (
          <Popover>
            <PopoverTrigger className="titel" aria-label={`Titel und Beschreibung von ${titel} ändern`}><b>{titel}</b><Pencil /></PopoverTrigger>
            <PopoverContent align="start" className="titelfelder">{felder}</PopoverContent>
          </Popover>
        ) : <b className="titel">{titel}</b>}
        <small>{stand}</small>
      </div>
      <div className="werkzeug">
        <button type="button" className="kopfknopf" aria-label="Rückgängig" disabled={!verlauf.hasPast} onClick={() => verlauf.back()}><Undo2 /></button>
        <button type="button" className="kopfknopf" aria-label="Wiederholen" disabled={!verlauf.hasFuture} onClick={() => verlauf.forward()}><Redo2 /></button>
        <button type="button" className="kopfknopf" aria-label="Leiste mit Bausteinen" aria-pressed={ui.leftSideBarVisible}
          onClick={() => dispatch({ type: "setUi", ui: { leftSideBarVisible: !ui.leftSideBarVisible } })}><PanelLeft /></button>
        <button type="button" className="kopfknopf" aria-label="Leiste mit Feldern" aria-pressed={ui.rightSideBarVisible}
          onClick={() => dispatch({ type: "setUi", ui: { rightSideBarVisible: !ui.rightSideBarVisible } })}><PanelRight /></button>
      </div>
      <div className="taten">
        {[sichern, hauptknopf].map((s, i) => (
          <button key={s.name} type="button" className={i ? "haupt" : "neben"} data-tour={s.tour} disabled={s.gesperrt} onClick={() => s.tun(daten as Data)}>
            <span className="lang">{s.name}</span><span className="kurz" aria-hidden="true">{s.kurz ?? s.name}</span>
          </button>
        ))}
      </div>
      <Menue aufgaben={aufgaben} />
    </header>
  );
}

/** Als Konstante, damit Puck die Kopfzeile nicht bei jeder Eingabe neu aufbaut. */
export const KOPF_STATT_PUCK = { header: () => <Kopfzeile /> };
