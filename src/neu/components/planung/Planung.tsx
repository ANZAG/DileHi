import { useState, type FormEvent } from "react";
import { addDays, parseISO } from "date-fns";
import { nachMuster } from "@/lib/datumsmuster";
import { Check, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Abschnitt } from "@/neu/components/anmeldung/Dashboard";
import { AlsNaechstes, Zustaendig, type Mitglied } from "./Bausteine";
import Punktliste, { Ring } from "./Punktliste";
import type { Punkt } from "./punkte";
import type { Mithilfe } from "./usePlanung";
import { VORSCHLAEGE, ausVorgabe, naechsteAufgaben, type EigenerPunkt, type Einstellungen, type Gruppe, type Vorgabe } from "./planung";

const GRUPPEN: { id: Gruppe; name: string }[] = [{ id: "anfang", name: "Am Anfang" }, { id: "fein", name: "Feinplanung" }, { id: "danach", name: "Danach" }];

/** Eine große Zahl gegen das, womit am Anfang grob gerechnet wurde. */
function Kennzahl({ name, wert, erwartet, onTipp }: { name: string; wert: number; erwartet?: number; onTipp: () => void }) {
  return (
    <button type="button" className="kennzahl" onClick={onTipp}>
      <Ring anteil={erwartet ? Math.min(1, wert / erwartet) : wert > 0 ? 1 : 0}><b>{wert}</b></Ring>
      <strong>{name}</strong>
      <small>{erwartet ? `von etwa ${erwartet}` : "Schätzung fehlt"}</small>
    </button>
  );
}

interface Props {
  punkte: Punkt[];
  einst: Einstellungen;
  leute: number;
  /** Fehlt, wer die Anmeldungen nicht im Einzelnen sehen darf. */
  zelte?: number;
  /** Solange die Anmeldung läuft, ist jeder Mangel nur vorläufig. */
  anmeldungOffen: boolean;
  beginn?: string;
  ende?: string | null;
  mitglieder: Mitglied[];
  ich?: string;
  /** Wer die Veranstaltung leitet. */
  leitung?: string;
  onLeitung?: (id: string | undefined) => void;
  mithilfe: Mithilfe;
  /** Ohne Angabe lässt sich nur das Eigene abhaken. */
  speichere?: (patch: Partial<Einstellungen>) => void;
  oeffne: (id: string) => void;
}

/**
 * Die Planung einer Veranstaltung auf einer Seite: oben, wie viele kommen und
 * was als Nächstes ansteht, darunter jeder Punkt als Zeile mit seinem Stand
 * und der Person, die sich kümmert. Alles Weitere liegt hinter der Zeile.
 */
export default function Planung({ punkte, einst, leute, zelte, anmeldungOffen, beginn, ende, mitglieder, ich, leitung, onLeitung, mithilfe, speichere, oeffne }: Props) {
  const [dazu, setDazu] = useState(false);
  const aufgaben = einst.plan_aufgaben ?? [];
  const wer = einst.plan_wer ?? {};
  const vorbei = !!beginn && new Date(ende ?? beginn) < new Date();
  const jetzt: Gruppe = vorbei ? "danach" : anmeldungOffen || leute === 0 ? "anfang" : "fein";
  const datum = (d: Date) => nachMuster(d, "d. MMMM");
  const wann: Record<Gruppe, string | undefined> = {
    anfang: einst.closes_at ? `bis ${datum(parseISO(einst.closes_at))}` : undefined,
    fein: jetzt === "anfang" && einst.closes_at ? `ab ${datum(addDays(parseISO(einst.closes_at), 1))}` : beginn ? `bis ${datum(parseISO(beginn))}` : undefined,
    danach: beginn ? `ab ${datum(addDays(parseISO(ende ?? beginn), 1))}` : undefined,
  };
  const nameVon = (id: string) => punkte.find((p) => p.id === id)?.name ?? "Planung";

  return (
    <div className="planung">
      <div className="plan-leitung"><span>Leitung</span><Zustaendig wer={leitung} mitglieder={mitglieder} ich={ich} wofuer="Leitung" onWahl={onLeitung} /></div>
      <div className="plan-oben">
        <Kennzahl name="Leute" wert={leute} erwartet={einst.plan_erwartet?.leute} onTipp={() => oeffne("teilnehmende")} />
        {zelte !== undefined && <Kennzahl name="Zelte" wert={zelte} erwartet={einst.plan_erwartet?.zelte} onTipp={() => oeffne("teilnehmende")} />}
        <AlsNaechstes aufgaben={naechsteAufgaben(aufgaben).slice(0, 3)} nameVon={nameVon} mitglieder={mitglieder} oeffne={oeffne}
          onFertig={(a) => {
            if (speichere) return () => speichere({ plan_aufgaben: aufgaben.map((x) => (x.id === a.id ? { ...x, fertig: true } : x)) });
            return ich && a.wer === ich ? () => mithilfe.hake("task", a.id, "fertig", true) : undefined;
          }} />
      </div>

      {GRUPPEN.map((g) => {
        const hier = punkte.filter((p) => p.gruppe === g.id);
        if (hier.length === 0) return null;
        return (
          <Abschnitt key={g.id} titel={g.name} zusatz={<span className="plan-wann">{g.id === jetzt && <b>Jetzt</b>}{wann[g.id]}</span>}>
            <Punktliste
              punkte={hier} vorlaeufig={g.id === "fein" && anmeldungOffen} wer={wer} mitglieder={mitglieder} ich={ich} oeffne={oeffne}
              onWer={speichere && ((punkt, id) => speichere({ plan_wer: { ...wer, [punkt]: id ?? "" } }))}
              offeneAufgaben={(punkt) => aufgaben.filter((a) => a.bereich === punkt && !a.fertig).length}
            />
          </Abschnitt>
        );
      })}

      {speichere && <button type="button" className="punkt-dazu" onClick={() => setDazu(true)}><Plus size={20} aria-hidden /> Punkt hinzufügen</button>}
      {dazu && speichere && (
        <PunktDazu
          vorhanden={einst.plan_punkte ?? []}
          onClose={() => setDazu(false)}
          onDazu={(punkt, vorgaben) => speichere({
            plan_punkte: [...(einst.plan_punkte ?? []), punkt],
            plan_aufgaben: [...aufgaben, ...vorgaben.map((v) => ausVorgabe(v, punkt.id, crypto.randomUUID(), beginn))],
          })}
        />
      )}
    </div>
  );
}

/** Fenster mit üblichen Punkten zum Antippen und einem Feld für einen eigenen. */
function PunktDazu({ vorhanden, onDazu, onClose }: { vorhanden: EigenerPunkt[]; onDazu: (p: EigenerPunkt, aufgaben: Vorgabe[]) => void; onClose: () => void }) {
  const [name, setName] = useState("");
  const [gruppe, setGruppe] = useState<Gruppe>("fein");
  const eigener = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onDazu({ id: `p-${crypto.randomUUID()}`, name: name.trim(), gruppe }, []);
    onClose();
  };
  return (
    <Dialog open onOpenChange={(offen) => !offen && onClose()}>
      <DialogContent className="punktwahl">
        <DialogHeader>
          <DialogTitle>Punkt hinzufügen</DialogTitle>
          <DialogDescription>Tippe an, was ihr diesmal braucht. Die ersten Aufgaben stehen schon drin.</DialogDescription>
        </DialogHeader>
        {GRUPPEN.map((g) => (
          <section key={g.id}>
            <h3>{g.name}</h3>
            <ul>
              {VORSCHLAEGE.filter((v) => v.gruppe === g.id && !v.fest).map((v) => {
                const da = vorhanden.some((p) => p.name === v.name);
                return (
                  <li key={v.name}>
                    <button type="button" disabled={da} onClick={() => onDazu({ id: `p-${crypto.randomUUID()}`, name: v.name, gruppe: v.gruppe }, v.aufgaben)}>
                      <span><b>{v.name}</b><small>{v.hinweis}</small></span>
                      <i aria-hidden>{da ? <Check size={18} /> : <Plus size={18} />}</i>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        <form onSubmit={eigener}>
          <h3>Etwas anderes</h3>
          <div className="aufgabe-neu">
            <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Name des Punkts" placeholder="Wie heißt der Punkt?" />
            <select value={gruppe} onChange={(e) => setGruppe(e.target.value as Gruppe)} aria-label="Wann steht er an?">
              {GRUPPEN.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
            <button type="submit" className="rund" aria-label="Punkt hinzufügen" disabled={!name.trim()}><Plus size={20} /></button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
