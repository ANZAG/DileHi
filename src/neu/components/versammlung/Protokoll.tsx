import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import ForumEditor from "@/components/forum/ForumEditorNachgeladen";
import { sanitizePostHtml } from "@/components/forum/sanitize";
import type { Ankuendigung } from "@/daten/ankuendigungen";
import { ladeTeilnahmen, veranstaltungSchluessel, type Veranstaltung } from "@/daten/veranstaltungen";
import {
  berichtigeZeiten, ladeNotizen, oeffneProtokoll, sichereNotiz, unterschreibe, versammlungSchluessel, type Protokollblatt,
} from "@/daten/versammlungen";
import { ladeErgebnisse, wahlSchluessel } from "@/daten/wahlen";
import { useAuth } from "@/hooks/useAuth";
import { nachMuster } from "@/lib/datumsmuster";
import { SEITE } from "@/lib/layout";
import { Seitenkopf } from "@/neu/components/intern/Seitenkopf";
import { useVersammlung } from "@/neu/components/versammlung/daten";
import { ergebnisInWorten, protokollblatt, tagesordnung } from "@/neu/components/versammlung/stand";

/** Eine festgehaltene Uhrzeit. Der Protokollant kann sie berichtigen, falls jemand den Knopf zu spät gedrückt hat. */
function Uhrzeit({ text, iso, aendern }: { text: string; iso: string; aendern?: (iso: string) => void }) {
  const [wert, setWert] = useState(nachMuster(iso, "HH:mm"));
  if (!aendern) return <p className="bekannt">{text} um {nachMuster(iso, "H:mm")} Uhr</p>;
  const uebernimm = () => {
    const [h, m] = wert.split(":").map(Number);
    if (Number.isNaN(m) || wert === nachMuster(iso, "HH:mm")) return;
    const neu = new Date(iso);
    neu.setHours(h, m, 0, 0);
    aendern(neu.toISOString());
  };
  return <p className="bekannt"><label>{text} um <input type="time" value={wert} onChange={(e) => setWert(e.target.value)} onBlur={uebernimm} /></label> Uhr</p>;
}

/** Ein Punkt des Protokolls mit Editor; gesichert wird beim Zuklappen. */
function Punkttext({ titel, text, sichern, gesperrt }: { titel: string; text: string | null; sichern: (html: string) => void; gesperrt: boolean }) {
  const [entwurf, setEntwurf] = useState<string | null>(null);
  if (entwurf !== null) return (
    <div className="antwortfeld">
      <ForumEditor value={entwurf} onChange={setEntwurf} umfang="knapp" placeholder={`Was wurde zu „${titel}“ gesagt oder beschlossen?`} beschriftung={`Text zu ${titel}`} />
      <button type="button" className="knopf hell" disabled={gesperrt} onClick={() => { sichern(entwurf); setEntwurf(null); }}>Speichern</button>
    </div>
  );
  if (!text) return <button type="button" className="schreiben" onClick={() => setEntwurf("")}><Plus aria-hidden />Text schreiben</button>;
  return (
    <div className="geschrieben">
      <div className="brief" dangerouslySetInnerHTML={{ __html: sanitizePostHtml(text) }} />
      <button type="button" aria-label={`Text zu ${titel} ändern`} onClick={() => setEntwurf(text)}><Pencil aria-hidden /></button>
    </div>
  );
}

/**
 * Das Protokoll einer Versammlung. Die Punkte kommen aus der Tagesordnung der Einladung;
 * was die Anwendung schon weiß, steht in Grau darunter und lässt sich nicht verändern.
 *
 * Schreiben kann nur der gewählte Protokollant. Alle anderen lesen es, sobald es unterschrieben ist.
 */
export function Protokoll({ termin, einladung }: { termin: Veranstaltung; einladung?: Ankuendigung }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { verlauf, wahlen, stimmen, namen } = useVersammlung(termin);
  const schreibt = !!user && verlauf?.minute_taker === user.id;
  const darfAendern = schreibt && !verlauf?.signed_at;
  const { data: ergebnisse = [], isFetched: gezaehlt } = useQuery({ queryKey: wahlSchluessel.ergebnisse(), queryFn: ladeErgebnisse });
  const { data: teilnahmen = [] } = useQuery({ queryKey: veranstaltungSchluessel.teilnahmen(), queryFn: ladeTeilnahmen });
  const { data: texte = {}, isFetched: geladen } = useQuery({ queryKey: versammlungSchluessel.notizen(termin.id), queryFn: () => ladeNotizen(termin.id), enabled: schreibt });
  const aendere = useMutation({
    mutationFn: (schritt: () => Promise<void>) => schritt(),
    onSuccess: () => qc.invalidateQueries({ queryKey: versammlungSchluessel.alle }),
    meta: { fehler: "Nicht gespeichert" },
  });

  const kopf = <Seitenkopf krumen={[{ label: "Versammlungen", to: "/intern/versammlungen" }]} titel="Protokoll" />;
  if (!verlauf || (!schreibt && !verlauf.signed_at)) return <div className={SEITE}>{kopf}<p>Das Protokoll erscheint hier, sobald es unterschrieben ist.</p></div>;

  const entwurf = (): Protokollblatt => {
    const da = stimmen.reduce((s, m) => s + m.vote_count, 0), vertreten = stimmen.filter((m) => m.represented_by).length;
    const entschuldigt = teilnahmen.filter((t) => t.event_id === termin.id && t.status === "declined").map((t) => namen[t.user_id]).filter(Boolean);
    return protokollblatt({
      termin,
      tagesordnung: tagesordnung(einladung?.content),
      eroeffnung: [
        einladung && `Eingeladen am ${nachMuster(einladung.created_at, "d. MMMM yyyy")}`,
        stimmen.length > 0 && `${da} von ${stimmen.length} Stimmen sind da${vertreten ? `, davon ${vertreten} vertreten` : ""}`,
        entschuldigt.length > 0 && `Entschuldigt: ${entschuldigt.join(", ")}`,
        user && `Protokoll: ${namen[user.id] ?? ""}`,
      ].filter((z): z is string => !!z),
      wahlen: wahlen.filter((w) => w.status === "closed").map((w) => ({
        titel: w.title, begruendung: w.description, ergebnis: ergebnisInWorten(ergebnisse.filter((e) => e.election_id === w.id), w.is_person_vote),
      })),
      texte,
    });
  };
  const blatt = verlauf.record ?? entwurf();
  const { opened_at: eroeffnet, closed_at: geschlossen } = verlauf;

  return (
    <div className={SEITE}>
      {kopf}
      <article className="protokoll">
        <header>
          <h2>{blatt.titel}</h2>
          <p>{nachMuster(blatt.beginn, "EEEE, d. MMMM yyyy, H:mm 'Uhr'")}{blatt.ort && <><br />{blatt.ort}</>}</p>
        </header>
        <ol>
          {blatt.items.map((p, i) => (
            <li key={p.titel}>
              <h3>{p.titel}</h3>
              {i === 0 && <Uhrzeit key={eroeffnet} text="Eröffnet" iso={eroeffnet} aendern={darfAendern ? (iso) => aendere.mutate(() => berichtigeZeiten(termin.id, iso, geschlossen)) : undefined} />}
              {p.bekannt.map((z) => <p key={z} className="bekannt">{z}</p>)}
              {darfAendern
                ? geladen && <Punkttext titel={p.titel} text={p.text} gesperrt={aendere.isPending} sichern={(html) => aendere.mutate(() => sichereNotiz(termin.id, p.titel, html))} />
                : p.text && <div className="brief" dangerouslySetInnerHTML={{ __html: sanitizePostHtml(p.text) }} />}
            </li>
          ))}
        </ol>
        {geschlossen && <div className="schluss"><Uhrzeit key={geschlossen} text="Geschlossen" iso={geschlossen} aendern={darfAendern ? (iso) => aendere.mutate(() => berichtigeZeiten(termin.id, eroeffnet, iso)) : undefined} /></div>}
        {verlauf.signed_at ? (
          <footer>
            <p><b>Unterschrieben von {verlauf.signed_name}</b><br />{nachMuster(verlauf.signed_at, "d. MMMM yyyy, H:mm 'Uhr'")}</p>
            {schreibt && <button type="button" className="knopf hell" disabled={aendere.isPending} onClick={() => aendere.mutate(() => oeffneProtokoll(termin.id))}>Noch einmal öffnen</button>}
          </footer>
        ) : (
          <footer>
            {geschlossen && <button type="button" className="knopf" disabled={aendere.isPending || !geladen || !gezaehlt} onClick={() => aendere.mutate(() => unterschreibe(termin.id, entwurf()))}>Unterschreiben</button>}
            <p>{geschlossen ? "Dein Klick gilt als Unterschrift. Danach können es alle Mitglieder lesen." : "Unterschreiben kannst du, sobald der Vorstand die Versammlung geschlossen hat."}<br /><Link to="/intern/versammlungen">Später weiterschreiben</Link></p>
          </footer>
        )}
      </article>
    </div>
  );
}
