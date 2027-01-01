import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { ladeFruehere, planungSchluessel } from "@/daten/planung";
import { Abschnitt } from "@/neu/components/anmeldung/Dashboard";
import { Haken, Loeschzeile, Zustaendig, type Mitglied } from "./Bausteine";
import type { Mithilfe } from "./usePlanung";
import Zettel from "./Zettel";
import { OHNE_GRUPPE, kommtZurueck, lesePackstueck, vonVorn, vorlage, type Packstueck } from "./packliste";

/** Die jüngste Packliste einer anderen Veranstaltung. */
function useLetztePackliste(eventId: string | undefined, aktiv: boolean) {
  return useQuery({
    queryKey: planungSchluessel.frueher("packing"),
    queryFn: () => ladeFruehere("packing"),
    enabled: aktiv,
    select: (eintraege) => {
      const andere = eintraege.filter((e) => e.event_id !== eventId);
      return andere.filter((e) => e.event_id === andere[0].event_id).map((e) => ({ ...(e.data as unknown as Packstueck), id: e.item_id }));
    },
  });
}

/** Was mitmuss: vor der Fahrt eingepackt abhaken, nach dem Lager dieselbe Liste rückwärts. */
export default function Packliste({ eventId, liste, vorbei, titel, mitglieder, ich, onChange, mithilfe, packtMit }: {
  eventId?: string;
  liste: Packstueck[];
  /** Das Lager ist vorbei, dann zeigt die Liste zuerst den Rückweg. */
  vorbei: boolean;
  titel?: string;
  mitglieder: Mitglied[];
  ich?: string;
  /** Ohne Angabe lässt sich nur übernehmen und abhaken. */
  onChange?: (liste: Packstueck[]) => void;
  mithilfe: Mithilfe;
  /** Wer angemeldet ist, darf alles abhaken, nicht nur das Eigene. */
  packtMit: boolean;
}) {
  const [zurueck, setZurueck] = useState(vorbei);
  const [neu, setNeu] = useState("");
  const { data: letzte } = useLetztePackliste(eventId, liste.length === 0 && !!onChange);
  const hier = zurueck ? kommtZurueck(liste) : liste;
  const erledigt = (p: Packstueck) => !!(zurueck ? p.zurueck : p.eingepackt);
  const offen = hier.filter((p) => !erledigt(p));
  const gruppen = [...new Set(hier.map((p) => p.gruppe))].sort((a, b) => Number(a === OHNE_GRUPPE) - Number(b === OHNE_GRUPPE));
  const nameVon = (id?: string) => mitglieder.find((m) => m.id === id)?.display_name;
  const aendere = (id: string, was: Partial<Packstueck>) => onChange?.(liste.map((p) => (p.id === id ? { ...p, ...was } : p)));
  const feld = zurueck ? "zurueck" : "eingepackt";
  const hake = (p: Packstueck) => {
    if (onChange) return () => aendere(p.id, { [feld]: !p[feld] });
    return packtMit || (ich && p.wer === ich) ? () => mithilfe.hake("packing", p.id, feld, !p[feld]) : undefined;
  };
  const dazu = (e: FormEvent) => {
    e.preventDefault();
    const p = lesePackstueck(neu);
    if (!p) return;
    onChange?.([...liste, p]);
    setNeu("");
  };
  return (
    <>
      {liste.length === 0 && (
        <div className="leerstart">
          <p className="dash-satz">{onChange ? "Was muss mit, und wer packt es ein?" : "Noch steht nichts auf der Liste."}</p>
          {onChange && <button type="button" className="knopf" onClick={() => onChange(letzte?.length ? vonVorn(letzte) : vorlage())}>{letzte?.length ? "Liste vom letzten Mal nehmen" : "Mit der Vereinsliste anfangen"}</button>}
        </div>
      )}
      {liste.length > 0 && (
        <>
          <div className="umschalter packweg" role="group" aria-label="Hinweg oder Rückweg">
            <button type="button" aria-pressed={!zurueck} onClick={() => setZurueck(false)}>Hinweg</button>
            <button type="button" aria-pressed={zurueck} onClick={() => setZurueck(true)}>Rückweg</button>
          </div>
          {hier.length === 0
            ? <p className="dash-satz">Hier steht, was wieder da sein muss, sobald auf dem Hinweg etwas eingepackt ist.</p>
            : <Zettel name="Packliste" titel={titel} hinweis={offen.length === 0 ? (zurueck ? "Alles wieder da" : "Alles eingepackt") : `${offen.length} von ${hier.length} ${zurueck ? "fehlen noch" : "noch einzupacken"}`}
                abschnitte={gruppen.map((g) => [g, offen.filter((p) => p.gruppe === g).map((p) => [p.anzahl, p.was, nameVon(p.wer) && `(${nameVon(p.wer)})`].filter(Boolean).join(" "))])} />}
        </>
      )}
      {gruppen.map((g) => (
        <Abschnitt key={g} titel={g}>
          <ul className="einkauf">
            {hier.filter((p) => p.gruppe === g).map((p) => (
              <Loeschzeile key={p.id} was={p.was} className={erledigt(p) ? "fertig" : ""} onWeg={onChange && !zurueck ? () => onChange(liste.filter((x) => x.id !== p.id)) : undefined}>{(papierkorb) => <>
                <Haken an={erledigt(p)} was={`${p.was} ${zurueck ? "wieder da" : "eingepackt"}`} onTipp={hake(p)} />
                <p><b>{p.was}</b></p>
                {p.anzahl && <strong>{p.anzahl}</strong>}
                {!erledigt(p) && <Zustaendig nurBild wer={p.wer} mitglieder={mitglieder} ich={ich} wofuer={`${p.was} einpacken`} nurIch={!onChange}
                  onWahl={zurueck ? undefined : (wer) => (onChange ? aendere(p.id, { wer }) : mithilfe.uebernimm("packing", p.id, !!wer))} />}
                {papierkorb}
              </>}</Loeschzeile>
            ))}
          </ul>
        </Abschnitt>
      ))}
      {onChange && !zurueck && (
        <Abschnitt titel="Dazuschreiben">
          <form className="aufgabe-neu" onSubmit={dazu}>
            <input value={neu} onChange={(e) => setNeu(e.target.value)} aria-label="Weitere Sache" placeholder="z. B. 2 Seile" />
            <button type="submit" className="rund" aria-label="Auf die Liste setzen" disabled={!neu.trim()}><Plus size={20} /></button>
          </form>
        </Abschnitt>
      )}
    </>
  );
}
