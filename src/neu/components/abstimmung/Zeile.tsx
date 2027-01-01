import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Gavel, Pencil, Plus, Trash2 } from "lucide-react";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import ErgebnisBildKnopf from "@/components/elections/ErgebnisBildKnopf";
import type { ElectionResult } from "@/lib/wahlen";
import { loescheAbstimmungen, setzeAbstimmungsStatus, wahlSchluessel, zaehleVerbrauchteStimmen, type Abstimmung } from "@/daten/wahlen";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { useModule } from "@/hooks/useModule";
import { moduleOn } from "@/lib/module";
import { nachMuster } from "@/lib/datumsmuster";
import { ergebnisVon } from "@/lib/ergebnisBild";
import { ergebnisInWorten } from "@/neu/components/versammlung/stand";
import { AbstimmungsFenster } from "@/neu/components/abstimmung/AbstimmungsFenster";
import { oeffne, vorgeschlagene } from "@/neu/components/abstimmung/personen";
import { Stimmzettel } from "@/neu/components/abstimmung/Stimmzettel";

interface Props {
  wahl: Abstimmung;
  ergebnisse: ElectionResult[];
  /** Name des Themas, steht auf dem Ergebnisbild. */
  thema: string | null;
  /** Alle Stimmen, die in diesem Thema abgegeben werden können. */
  moeglich: number;
  /** Stimmen dieses Mitglieds; 0, wenn jemand anderes für es abstimmt. */
  meine: number;
  /** Namen der Mitglieder, für die dieses Mitglied abstimmt. */
  vertritt: string[];
  vertreter?: string;
}

/** Eine Abstimmung als Zeile: zugeklappt Frage und Stand, aufgeklappt Stimmzettel oder Ergebnis. */
export function Zeile({ wahl, ergebnisse, thema, moeglich, meine, vertritt, vertreter }: Props) {
  const { user, hasPermission } = useAuth();
  const { data: module } = useModule();
  const { toast } = useToast();
  const qc = useQueryClient();
  const leitet = hasPermission("elections.manage");
  const laeuft = wahl.status === "active", fertig = wahl.status === "closed", entwurf = wahl.status === "draft";
  const [offen, setOffen] = useState(laeuft);
  const [bearbeitet, setBearbeitet] = useState(false);
  const [loescht, setLoescht] = useState(false);

  const { data: verbraucht = 0 } = useQuery({
    queryKey: wahlSchluessel.verbrauchteStimmen(wahl.id, user?.id),
    queryFn: () => zaehleVerbrauchteStimmen(wahl.id, user!.id),
    enabled: !!user && laeuft,
  });
  const uebrig = Math.max(0, meine - verbraucht);
  const namen = ["Deine Stimme", ...vertritt.map((n) => `Für ${n}`)];
  // Kommt eine Vertretung erst nach der eigenen Abgabe dazu, passen Namen und übrige Stimmen nicht mehr zusammen.
  const fuer = namen.length === uebrig ? namen : Array.from({ length: uebrig }, (_, i) => uebrig === 1 ? "Deine Stimme" : `${i + 1}. Stimme`);

  const zeilen = ergebnisse.filter((e) => e.election_id === wahl.id).sort((a, b) => b.vote_count - a.vote_count);
  const abgegeben = zeilen.reduce((n, z) => n + z.vote_count, 0);

  const frisch = () => qc.invalidateQueries({ queryKey: wahlSchluessel.alle });
  const stelle = useMutation({ mutationFn: (status: string) => status === "active" ? oeffne(wahl) : setzeAbstimmungsStatus(wahl.id, status), onSuccess: frisch, meta: { fehler: "Nicht geändert" } });
  const loesche = useMutation({
    mutationFn: () => loescheAbstimmungen([wahl], user!.id),
    onSuccess: () => { void frisch(); toast({ variant: "erfolg", title: "Abstimmung gelöscht" }); },
    meta: { fehler: "Nicht gelöscht" },
  });

  const stand = entwurf ? "Entwurf, nur für den Vorstand sichtbar"
    : laeuft ? (leitet ? `Läuft, ${abgegeben} von ${moeglich} Stimmen abgegeben` : uebrig > 0 ? "Läuft" : vertreter ? `${vertreter} stimmt für dich ab` : "Deine Stimme ist abgegeben")
      : `${ergebnisInWorten(zeilen, wahl.is_person_vote)}${wahl.closed_at ? `, ${nachMuster(wahl.closed_at, "d. MMMM yyyy")}` : ""}`;
  const bild = fertig ? ergebnisVon(wahl, ergebnisse, moeglich) : null;

  return (
    <div className={`wahlzeile ${offen ? "auf" : ""} ${laeuft && uebrig > 0 ? "dran" : ""}`}>
      <h3>
        <button type="button" aria-expanded={offen} onClick={() => setOffen(!offen)}>
          <span><b>{wahl.title}</b><small>{stand}</small></span>
          {laeuft && uebrig > 0 && !offen && <em className="marke">Stimme fehlt</em>}
          <Plus aria-hidden strokeWidth={1.7} className="plus" />
        </button>
      </h3>
      {offen && (
        <div className="wahlinhalt">
          {wahl.description && <p>{wahl.description}</p>}
          {laeuft && uebrig > 0 && <Stimmzettel wahl={wahl} fuer={fuer} />}
          {laeuft && uebrig === 0 && <p>{vertreter ? `${vertreter} stimmt für dich ab. ` : "Deine Stimme ist abgegeben. "}Das Ergebnis steht hier, sobald die Abstimmung endet.</p>}
          {entwurf && <p className="still">{wahl.candidates.map((k) => k.name).join(", ") || "Noch keine Namen. Trag sie unter „Bearbeiten“ ein, dann kannst du starten."}</p>}
          {fertig && (
            <dl className="auszaehlung">
              {zeilen.map((z) => (
                <div key={z.candidate_id}>
                  <dt>{z.candidate_name}</dt>
                  <dd><i style={{ width: `${abgegeben ? (z.vote_count / abgegeben) * 100 : 0}%` }} /></dd>
                  <dd>{z.vote_count}</dd>
                </div>
              ))}
              <p>{abgegeben} von {moeglich} möglichen Stimmen</p>
            </dl>
          )}
          {loescht ? (
            <Rueckfrage frage={`„${wahl.title}“ löschen?`} hinweis={fertig ? "Das Ergebnis bleibt im Löschprotokoll." : undefined} beschaeftigt={loesche.isPending} onBestaetigen={() => loesche.mutate()} onAbbrechen={() => setLoescht(false)} />
          ) : (leitet || bild) && (
            <div className="wahltaten">
              {leitet && entwurf && <button type="button" className="knopf" disabled={stelle.isPending || (wahl.is_person_vote && !vorgeschlagene(wahl).length)} onClick={() => stelle.mutate("active")}>Starten</button>}
              {leitet && laeuft && <button type="button" className="knopf hell" disabled={stelle.isPending} onClick={() => stelle.mutate("closed")}>Abstimmung beenden</button>}
              {bild && <ErgebnisBildKnopf thema={thema} ergebnisse={[bild]} label="Ergebnis als Bild" />}
              {fertig && hasPermission("resolutions.manage") && moduleOn(module, "resolutions") && <Link to={`/intern/beschluesse?aus=${wahl.id}`}><Gavel size={17} aria-hidden />Als Beschluss</Link>}
              {leitet && entwurf && <button type="button" onClick={() => setBearbeitet(true)}><Pencil size={17} aria-hidden />Bearbeiten</button>}
              {leitet && <button type="button" className="weg" onClick={() => setLoescht(true)}><Trash2 size={17} aria-hidden />Löschen</button>}
            </div>
          )}
        </div>
      )}
      {bearbeitet && <AbstimmungsFenster wahl={wahl} onClose={() => setBearbeitet(false)} />}
    </div>
  );
}
