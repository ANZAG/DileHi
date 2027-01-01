import { Fragment, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Pencil, Plus, Vote } from "lucide-react";
import type { Veranstaltung } from "@/daten/veranstaltungen";
import { ladeErgebnisse, setzeAbstimmungsStatus, wahlSchluessel, type Abstimmung } from "@/daten/wahlen";
import { useAuth } from "@/hooks/useAuth";
import { AbstimmungsFenster } from "@/neu/components/abstimmung/AbstimmungsFenster";
import { Namen } from "@/neu/components/abstimmung/Namen";
import { bereiteVor, oeffne, setzeNamen, vorgeschlagene, VORLAGEN, type Eingabe } from "@/neu/components/abstimmung/personen";
import { Stimmzettel } from "@/neu/components/abstimmung/Stimmzettel";
import { ergebnisInWorten, themaTitel, type Zeitpunkt } from "@/neu/components/versammlung/stand";

/** Die Abstimmungen im Voraus anlegen und ändern. Steht beim Vorstand unter „Vorher“. */
export function Vorbereiten({ wahlen, themaId, termin }: { wahlen: Abstimmung[]; themaId?: string; termin: Veranstaltung }) {
  const [auf, setAuf] = useState(false);
  const [fenster, setFenster] = useState<Abstimmung | "neu" | null>(null);
  const { user } = useAuth();
  const qc = useQueryClient();
  const ausVorlage = useMutation({
    mutationFn: (eingaben: Eingabe[]) => bereiteVor(eingaben, { themaId, themaTitel: themaTitel(termin), terminId: termin.id, userId: user!.id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: wahlSchluessel.alle }),
    meta: { fehler: "Nicht angelegt" },
  });
  const vorlagen = VORLAGEN.map((v) => ({ name: v.name, fehlt: v.wahlen.filter((w) => !wahlen.some((x) => x.title === w.titel)) })).filter((v) => v.fehlt.length);
  return (
    <>
      <button type="button" className={`schritt ${auf ? "auf" : ""}`} aria-expanded={auf} onClick={() => setAuf(!auf)}>
        <Vote aria-hidden strokeWidth={1.7} />
        <span><b>Abstimmungen</b><small>{wahlen.length ? `${wahlen.length} vorbereitet, im Termin öffnest du sie der Reihe nach` : "Noch keine vorbereitet"}</small></span>
        <Plus aria-hidden strokeWidth={1.7} className="plus" />
      </button>
      {auf && (
        <div className="vorbereitet">
          {wahlen.map((w) => <button key={w.id} type="button" onClick={() => setFenster(w)}><span><b>{w.title}</b><small>{w.candidates.map((k) => k.name).join(", ") || "Namen kommen in der Versammlung dazu"}</small></span><Pencil aria-hidden strokeWidth={1.7} /></button>)}
          <div className="dazu">
            {vorlagen.map((v) => <button key={v.name} type="button" className="knopf hell" disabled={ausVorlage.isPending} onClick={() => ausVorlage.mutate(v.fehlt)}><Plus size={18} aria-hidden />{v.name}</button>)}
            <button type="button" className="knopf hell" onClick={() => setFenster("neu")}><Plus size={18} aria-hidden />{vorlagen.length ? "Eigene Frage" : "Abstimmung"}</button>
          </div>
        </div>
      )}
      {fenster && <AbstimmungsFenster wahl={fenster === "neu" ? undefined : fenster} themaId={themaId} termin={termin} onClose={() => setFenster(null)} />}
    </>
  );
}

/**
 * Die Abstimmungen einer Versammlung, ein Punkt nach dem anderen.
 *
 * Der Vorstand öffnet und schließt sie der Reihe nach. Mitglieder sehen einen Punkt erst, wenn er offen ist.
 */
export function Wahlen({ wahlen, themaId, termin, leitet, zeitpunkt, stimmen, wartet, fuer }: {
  wahlen: Abstimmung[]; themaId?: string; termin: Veranstaltung; leitet: boolean; zeitpunkt: Zeitpunkt; stimmen: number; wartet: (id: string) => boolean;
  /** Für wen dieses Mitglied abstimmt: „Deine Stimme“ und die Namen der Vertretenen. */
  fuer: string[];
}) {
  const qc = useQueryClient();
  const offene = wahlen.filter((a) => a.status === "active");
  const { data: ergebnisse = [] } = useQuery({ queryKey: wahlSchluessel.ergebnisse(), queryFn: ladeErgebnisse });
  const stelle = useMutation({
    mutationFn: ({ wahl, status }: { wahl: Abstimmung; status: string }) => status === "active" ? oeffne(wahl) : setzeAbstimmungsStatus(wahl.id, status),
    onSuccess: () => Promise.all([wahlSchluessel.abstimmungen(), wahlSchluessel.ergebnisse(), wahlSchluessel.stimmen()].map((queryKey) => qc.invalidateQueries({ queryKey }))),
    meta: { fehler: "Nicht geändert" },
  });

  const benenne = useMutation({
    mutationFn: ({ wahl, namen }: { wahl: Abstimmung; namen: string[] }) => setzeNamen(wahl, namen),
    onSuccess: () => qc.invalidateQueries({ queryKey: wahlSchluessel.abstimmungen() }),
    meta: { fehler: "Nicht gespeichert" },
  });
  const [neu, setNeu] = useState(false);
  if (zeitpunkt === "vorher") return leitet || !wahlen.length ? null
    : <div className="schritt still"><Vote aria-hidden strokeWidth={1.7} /><span><b>Abstimmungen</b><small>Erscheinen hier, sobald sie im Termin geöffnet werden</small></span></div>;

  const sichtbar = leitet && zeitpunkt === "termin" ? wahlen : wahlen.filter((a) => a.status !== "draft");
  const naechste = offene.length ? undefined : wahlen.find((a) => a.status === "draft")?.id;
  return (
    <>
      {sichtbar.map((a) => {
        const fertig = a.status === "closed", offen = a.status === "active";
        const personen = a.is_person_vote, eintragen = leitet && personen && a.id === naechste && zeitpunkt === "termin";
        const auszaehlung = ergebnisse.filter((e) => e.election_id === a.id);
        const text = fertig ? ergebnisInWorten(auszaehlung, personen)
          : offen ? (leitet ? `${auszaehlung.reduce((n, e) => n + e.vote_count, 0)} von ${stimmen} Stimmen abgegeben` : wartet(a.id) ? "Jetzt geöffnet" : "Deine Stimme ist abgegeben")
            : eintragen && !vorgeschlagene(a).length ? "Wer wird vorgeschlagen?" : a.id === naechste ? "Als Nächstes" : "Wartet";
        return (
          <Fragment key={a.id}>
          <div className="schritt stimmpunkt">
            {fertig ? <Check aria-hidden strokeWidth={2} /> : <Vote aria-hidden strokeWidth={1.7} />}
            <span><b>{a.title}</b><small>{text}</small></span>
            {leitet && offen && <button type="button" className="knopf hell" disabled={stelle.isPending} onClick={() => stelle.mutate({ wahl: a, status: "closed" })}>Schließen</button>}
            {leitet && a.id === naechste && zeitpunkt === "termin" && <button type="button" className="knopf" disabled={stelle.isPending || benenne.isPending || (eintragen && !vorgeschlagene(a).length)} onClick={() => stelle.mutate({ wahl: a, status: "active" })}>Öffnen</button>}
          </div>
          {eintragen && <Namen namen={vorgeschlagene(a)} gesperrt={benenne.isPending} onChange={(namen) => benenne.mutate({ wahl: a, namen })} />}
          {offen && wartet(a.id) && a.description && <p className="wahltext">{a.description}</p>}
          {offen && wartet(a.id) && <Stimmzettel wahl={a} fuer={fuer} />}
          </Fragment>
        );
      })}
      {!leitet && zeitpunkt === "termin" && !offene.length && wahlen.some((a) => a.status === "draft") && (
        <div className="schritt still"><Vote aria-hidden strokeWidth={1.7} /><span><b>Abstimmungen</b><small>Die nächste erscheint hier, sobald sie geöffnet wird</small></span></div>
      )}
      {leitet && zeitpunkt === "termin" && <button type="button" className="schritt dazu" onClick={() => setNeu(true)}><Plus aria-hidden strokeWidth={1.7} /><span><b>Abstimmung hinzufügen</b></span></button>}
      {neu && <AbstimmungsFenster themaId={themaId} termin={termin} onClose={() => setNeu(false)} />}
    </>
  );
}
