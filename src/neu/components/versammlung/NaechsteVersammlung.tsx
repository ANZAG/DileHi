import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronRight, DoorClosed, DoorOpen, FileText, Mail, PenLine, Plus, UserRound } from "lucide-react";
import type { Ankuendigung } from "@/daten/ankuendigungen";
import { ladeFormulare, ladeMeineAnmeldungen, ladeTeilnahmen, schalteTeilnahme, veranstaltungSchluessel, type Veranstaltung } from "@/daten/veranstaltungen";
import { eroeffneVersammlung, setzeGeschlossen, setzeProtokollant, versammlungSchluessel } from "@/daten/versammlungen";
import { ladeMeineStimmen, wahlSchluessel } from "@/daten/wahlen";
import { useAuth } from "@/hooks/useAuth";
import type { Antwort } from "@/lib/antworten";
import { uhrzeitDe } from "@/lib/datum";
import { nachMuster } from "@/lib/datumsmuster";
import { offeneAbstimmungen } from "@/lib/neuigkeiten";
import RepresentationDialog from "@/neu/components/elections/RepresentationDialog";
import { useMitlaufen, useVersammlung } from "@/neu/components/versammlung/daten";
import { istTag, zeitpunktVon } from "@/neu/components/versammlung/stand";
import { Vollmacht } from "@/neu/components/versammlung/Vollmacht";
import { Vorbereiten, Wahlen } from "@/neu/components/versammlung/Wahlen";

/** Die nächste Versammlung auf einen Blick: links der Termin mit der eigenen Antwort, rechts der Ablauf. */
export function NaechsteVersammlung({ termin, einladung, antworten, children }: { termin: Veranstaltung; einladung?: Ankuendigung; antworten: number; children?: ReactNode }) {
  const { user, hasPermission } = useAuth();
  const qc = useQueryClient();
  const [offen, setOffen] = useState(false);
  const [vertreten, setVertreten] = useState(false);

  const { data: teilnahmen = [] } = useQuery({ queryKey: veranstaltungSchluessel.teilnahmen(), queryFn: ladeTeilnahmen });
  const meine = teilnahmen.find((t) => t.event_id === termin.id && t.user_id === user?.id);
  const { data: formulare = [] } = useQuery({ queryKey: veranstaltungSchluessel.formulare(), queryFn: ladeFormulare });
  const { data: anmeldungen = [] } = useQuery({ queryKey: veranstaltungSchluessel.meineAnmeldungenVon(user?.id), queryFn: () => ladeMeineAnmeldungen(user!.id), enabled: !!user });
  // Wer absagt, soll auch nicht mehr über das Formular angemeldet sein.
  const formular = formulare.find((f) => f.event_id === termin.id);
  const anmeldungId = formular && anmeldungen.find((a) => a.form_id === formular.id)?.id;
  const antwort = useMutation({
    mutationFn: (neu: Antwort) => schalteTeilnahme({ eventId: termin.id, userId: user!.id, antwort: neu, bisher: meine, anmeldungId }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: veranstaltungSchluessel.teilnahmen() });
      void qc.invalidateQueries({ queryKey: veranstaltungSchluessel.meineAnmeldungenVon(user?.id) });
    },
    meta: { fehler: "Nicht gespeichert" },
  });

  const { verlauf, thema, stimmen, wahlen, namen } = useVersammlung(termin);
  const { data: abgegeben = [] } = useQuery({ queryKey: wahlSchluessel.meineStimmen(user?.id), queryFn: () => ladeMeineStimmen(user!.id), enabled: !!user });
  const warten = new Set(offeneAbstimmungen(wahlen, abgegeben).map((a) => a.id));

  const leitet = hasPermission("elections.manage");
  const protokollant = verlauf?.minute_taker, unterschrieben = verlauf?.signed_at, eroeffnet = verlauf?.opened_at, geschlossen = verlauf?.closed_at;
  const zeitpunkt = zeitpunktVon(verlauf);
  const tag = istTag(termin.start_date);
  useMitlaufen(zeitpunkt === "termin" || (zeitpunkt === "vorher" && tag));
  const leite = useMutation({
    mutationFn: (schritt: () => Promise<void>) => schritt(),
    onSuccess: () => Promise.all([versammlungSchluessel.alle, wahlSchluessel.alle].map((queryKey) => qc.invalidateQueries({ queryKey }))),
    meta: { fehler: "Das hat nicht geklappt" },
  });
  const offeneWahl = wahlen.some((a) => a.status === "active"), ungeoeffnet = wahlen.filter((a) => a.status === "draft").length;
  const schreibt = !!user && protokollant === user.id;

  const vertretene = stimmen.filter((s) => s.represented_by);
  const fuer = vertretene.filter((s) => s.represented_by === user?.id).map((s) => namen[s.user_id]).filter(Boolean);
  const vertreter = stimmen.find((s) => s.user_id === user?.id)?.represented_by;
  const vertretung = leitet ? (vertretene.length ? `${vertretene.length} ${vertretene.length === 1 ? "Mitglied wird" : "Mitglieder werden"} vertreten` : "Niemand wird vertreten")
    : vertreter ? `${namen[vertreter] ?? "Jemand"} stimmt für dich ab`
      : fuer.length ? `Du stimmst auch für ${fuer.join(" und ")} ab`
        : meine?.status === "declined" ? "Wer stimmt für dich ab?" : "Du kannst nicht kommen? Gib deine Stimme weiter.";
  // Wer schon für andere abstimmt, kann die eigene Stimme nicht weitergeben. Nach dem Beginn ändert nur noch der Vorstand etwas.
  const aenderbar = leitet ? zeitpunkt !== "danach" : zeitpunkt === "vorher" && !fuer.length;

  const zumProtokoll = `/intern/versammlungen?protokoll=${termin.id}`;
  const auswahl = (
    <label className="schritt">
      <PenLine aria-hidden strokeWidth={1.7} />
      <span><b>Protokollant</b><small>{protokollant ? "Findet das Protokoll jetzt hier" : "Zu Beginn gewählt? Dann hier eintragen."}</small></span>
      <select value={protokollant ?? ""} disabled={leite.isPending} onChange={(e) => leite.mutate(() => setzeProtokollant(termin.id, e.target.value || null))}>
        <option value="">Bitte wählen</option>
        {stimmen.filter((s) => s.vote_count > 0).map((s) => ({ id: s.user_id, name: namen[s.user_id] ?? "" })).sort((a, b) => a.name.localeCompare(b.name, "de")).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
    </label>
  );
  const schreiben = <Link to={zumProtokoll} className="schritt"><PenLine aria-hidden strokeWidth={1.7} /><span><b>Protokoll schreiben</b><small>Tagesordnung und Ergebnisse stehen schon drin</small></span><ChevronRight aria-hidden strokeWidth={1.7} /></Link>;

  const wahl = (neu: Antwort, text: string) => {
    const an = meine?.status === neu;
    return <button type="button" aria-pressed={an} disabled={antwort.isPending} onClick={() => !an && antwort.mutate(neu)}>{an && <Check aria-hidden strokeWidth={2} />}{text}</button>;
  };

  return (
    <section className="versammlung" aria-label={termin.title}>
      <div className="wann">
        <div>
          <small>{nachMuster(termin.start_date, "EEEE, H:mm 'Uhr'")}</small>
          <time dateTime={termin.start_date}>{nachMuster(termin.start_date, "d. MMMM")}</time>
          <b>{termin.title}</b>
          {termin.location && <span>{termin.location}</span>}
        </div>
        {zeitpunkt === "vorher" && <div role="group" data-tour="versammlung-antwort" aria-label="Deine Antwort">{wahl("attending", "Ich komme")}{wahl("declined", "Ich fehle")}</div>}
      </div>

      <ol data-tour="versammlung-ablauf">
        <li className={zeitpunkt === "vorher" && !tag ? "jetzt" : ""}>
          <h2>Vorher</h2>
          {einladung && (
            <>
              <button type="button" className={`schritt ${offen ? "auf" : ""}`} aria-expanded={offen} onClick={() => setOffen(!offen)}>
                <Mail aria-hidden strokeWidth={1.7} />
                <span><b>Einladung und Tagesordnung</b><small>Verschickt am {nachMuster(einladung.created_at, "d. MMMM")}{antworten > 0 && `, ${antworten} ${antworten === 1 ? "Antwort" : "Antworten"}`}</small></span>
                <Plus aria-hidden strokeWidth={1.7} className="plus" />
              </button>
              {offen && children}
            </>
          )}
          {thema && (aenderbar
            ? <button type="button" className="schritt" onClick={() => setVertreten(true)}><UserRound aria-hidden strokeWidth={1.7} /><span><b>Vertretung</b><small>{vertretung}</small></span><ChevronRight aria-hidden strokeWidth={1.7} /></button>
            : (leitet || zeitpunkt === "vorher" || vertreter || fuer.length > 0) && <div className="schritt"><UserRound aria-hidden strokeWidth={1.7} /><span><b>Vertretung</b><small>{vertretung}</small></span></div>)}
          {leitet && zeitpunkt === "vorher" && <Vorbereiten wahlen={wahlen} themaId={thema?.id} termin={termin} />}
        </li>
        <li className={zeitpunkt === "termin" || (zeitpunkt === "vorher" && tag) ? "jetzt" : ""}>
          <h2>Im Termin</h2>
          {leitet && zeitpunkt === "vorher" && (
            <div className={`schritt ${tag ? "" : "still"}`} data-tour="versammlung-eroeffnen">
              <DoorOpen aria-hidden strokeWidth={1.7} />
              <span><b>Versammlung eröffnen</b><small>{tag ? "Danach öffnest du die Abstimmungen" : `Hier am ${nachMuster(termin.start_date, "d. MMMM")}, sobald ihr beginnt`}</small></span>
              {tag && <button type="button" className="knopf" disabled={leite.isPending} onClick={() => leite.mutate(() => eroeffneVersammlung(termin.id))}>Eröffnen</button>}
            </div>
          )}
          {eroeffnet && <div className="schritt"><DoorOpen aria-hidden strokeWidth={1.7} /><span><b>Eröffnet um {uhrzeitDe(eroeffnet)} Uhr</b>{geschlossen && <small>Geschlossen um {uhrzeitDe(geschlossen)} Uhr</small>}</span>
            {leitet && geschlossen && !unterschrieben && <button type="button" className="zurueck" disabled={leite.isPending} onClick={() => leite.mutate(() => setzeGeschlossen(termin.id, false))}>Wieder öffnen</button>}</div>}
          {leitet && zeitpunkt === "vorher" && <div className="schritt still"><PenLine aria-hidden strokeWidth={1.7} /><span><b>Protokollant</b><small>Wird zu Beginn gewählt, dann trägst du den Namen hier ein</small></span></div>}
          {leitet && zeitpunkt === "termin" && auswahl}
          {schreibt && zeitpunkt === "termin" && !unterschrieben && schreiben}
          <Wahlen wahlen={wahlen} themaId={thema?.id} termin={termin} leitet={leitet} zeitpunkt={zeitpunkt} stimmen={stimmen.reduce((n, s) => n + s.vote_count, 0)} wartet={(id) => warten.has(id) && !vertreter} fuer={["Deine Stimme", ...fuer.map((n) => `Für ${n}`)]} />
          {leitet && zeitpunkt === "termin" && (
            <div className="schritt">
              <DoorClosed aria-hidden strokeWidth={1.7} />
              <span><b>Versammlung schließen</b><small>{offeneWahl ? "Schließ zuerst die offene Abstimmung" : ungeoeffnet ? `${ungeoeffnet} ${ungeoeffnet === 1 ? "Abstimmung ist" : "Abstimmungen sind"} noch nicht geöffnet` : "Alle Abstimmungen sind erledigt"}</small></span>
              {!offeneWahl && <button type="button" className={`knopf ${ungeoeffnet ? "hell" : ""}`} disabled={leite.isPending} onClick={() => leite.mutate(() => setzeGeschlossen(termin.id, true))}>Schließen</button>}
            </div>
          )}
        </li>
        <li className={zeitpunkt === "danach" ? "jetzt" : ""}>
          <h2>Danach</h2>
          {unterschrieben
            ? <Link to={zumProtokoll} className="schritt"><FileText aria-hidden strokeWidth={1.7} /><span><b>Protokoll</b><small>Unterschrieben von {verlauf?.signed_name}</small></span><ChevronRight aria-hidden strokeWidth={1.7} /></Link>
            : zeitpunkt === "danach" && schreibt ? schreiben
              : zeitpunkt === "danach" && leitet && !protokollant ? auswahl
                : <div className="schritt still"><FileText aria-hidden strokeWidth={1.7} /><span><b>Protokoll</b><small>{leitet && protokollant ? `${namen[protokollant] ?? "Jemand"} schreibt noch` : "Erscheint hier, sobald es unterschrieben ist"}</small></span></div>}
        </li>
      </ol>

      {vertreten && thema && !leitet && user && <Vollmacht termin={termin} themaId={thema.id} ich={user.id} stimmen={stimmen} namen={namen} onClose={() => setVertreten(false)} />}
      {vertreten && thema && leitet && <RepresentationDialog groupId={thema.id} groupTitle={thema.title} isReadOnly={false} onClose={() => setVertreten(false)} />}
    </section>
  );
}
