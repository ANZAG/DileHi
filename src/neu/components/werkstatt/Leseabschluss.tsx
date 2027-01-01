import { useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Antrag, Stand, Vorgang } from "@/daten/werkstatt";
import { useMitgliederverzeichnis } from "@/daten/mitglieder";
import { WERKSTATT, gelesene, offene, type Betrachter } from "@/lib/werkstatt";
import { useWeiter } from "@/neu/hooks/useWerkstatt";

/** Ein Kapitel zum Prüfen. */
export interface Lesekapitel {
  nr: number;
  titel: string;
}

/** Nach dem letzten Kapitel: Anmerkungen zurückgeben oder das Buch weiterreichen. */
export function Leseabschluss({ v, antrag, kapitel, ich, zuKapitel }: { v: Vorgang; antrag: Antrag; kapitel: Lesekapitel[]; ich: Betrachter; zuKapitel: (nr: number) => void }) {
  const gehe = useNavigate();
  const weiter = useWeiter();
  const gegen = v.status === "second_reading";
  const { data: mitglieder = [] } = useMitgliederverzeichnis({ enabled: !gegen });
  const waehlbar = mitglieder.filter((m) => m.is_active && m.id !== ich.id && m.id !== v.requested_by);
  const [gewaehlt, setGewaehlt] = useState(v.second_reader ?? "");
  const wer = waehlbar.some((m) => m.id === gewaehlt) ? gewaehlt : "";
  const notizen = offene(antrag.anmerkungen);
  const ungelesen = kapitel.filter((k) => !gelesene(antrag).includes(k.nr) && !offene(antrag.anmerkungen, k.nr).length);
  const los = (zu: Stand, gegenleser?: string) => weiter.mutate({ id: v.id, zu, gegenleser }, { onSuccess: () => { gehe(`${WERKSTATT}/${v.id}`); scrollTo({ top: 0 }); } });
  const titel = (nr: number | null) => kapitel.find((k) => k.nr === nr)?.titel ?? "Zum ganzen Buch";

  return (
    <div className="leseabschluss">
      <h2>{ungelesen.length ? "Noch nicht alles gelesen" : notizen.length ? `${notizen.length} ${notizen.length === 1 ? "Anmerkung" : "Anmerkungen"}` : gegen ? "Alles gelesen" : "Alles passt"}</h2>
      {ungelesen.length > 0 && <ul>{ungelesen.map((k) => <li key={k.nr}><button type="button" className="tat" onClick={() => zuKapitel(k.nr)}>{k.titel}</button></li>)}</ul>}
      {notizen.length > 0 && (
        <ul className="alle-notizen">
          {notizen.map((a) => <li key={a.id}><button type="button" onClick={() => a.chapter !== null && zuKapitel(a.chapter)}><b>{titel(a.chapter)}</b><span>{a.body}</span></button></li>)}
        </ul>
      )}
      {notizen.length > 0 ? (
        <>
          <p className="lead">Wir arbeiten sie ein und melden uns über die Glocke.</p>
          <button type="button" className="knopf" disabled={weiter.isPending} onClick={() => los("revising")}>Anmerkungen abschicken</button>
        </>
      ) : !ungelesen.length && (gegen ? (
        <>
          <p className="lead">Mit deinem Ja kann {v.requester_name ?? "der Verein"} das Buch veröffentlichen.</p>
          <button type="button" className="knopf" disabled={weiter.isPending} onClick={() => los("approved")}>Freigeben</button>
        </>
      ) : (
        <>
          <div className="feld">
            <label htmlFor="wer">Wer soll gegenlesen?</label>
            <select id="wer" value={wer} onChange={(e) => setGewaehlt(e.target.value)}>
              <option value="">Bitte wählen</option>
              {waehlbar.map((m) => <option key={m.id} value={m.id}>{m.display_name}</option>)}
            </select>
          </div>
          <p className="lead">Am besten jemand, der sich mit dem Thema auskennt.</p>
          <button type="button" className="knopf" disabled={!wer || weiter.isPending} onClick={() => los("second_reading", wer)}>Zum Gegenlesen geben</button>
        </>
      ))}
    </div>
  );
}
