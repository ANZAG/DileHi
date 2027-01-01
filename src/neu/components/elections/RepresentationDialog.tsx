import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  aendereStimmrechte, anwesenheitsAenderungen, ladeAbstimmungen, ladeErgebnisse, ladeNamen, ladeStimmberechtigteVon,
  ladeVertretungsprotokoll, vertretungsAenderungen, wahlSchluessel,
} from "@/daten/wahlen";
import { zeitpunktDe } from "@/lib/datum";

interface Props {
  groupId: string;
  groupTitle: string;
  isReadOnly: boolean;
  onClose: () => void;
}

/** So viele fremde Stimmen darf ein Mitglied höchstens übernehmen; dieselbe Grenze zieht transfer_own_vote(). */
const HOECHSTENS = 3;
const DA = "da";
const WEG = "weg";

/** Wer kommt, wer fehlt und wer für wen abstimmt: eine Zeile und eine Auswahl je Mitglied. */
export default function RepresentationDialog({ groupId, groupTitle, isReadOnly, onClose }: Props) {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [protokollOffen, setProtokollOffen] = useState(false);
  const { data: mitglieder = [] } = useQuery({ queryKey: wahlSchluessel.stimmberechtigteVon(groupId), queryFn: () => ladeStimmberechtigteVon(groupId) });
  const { data: profile = [] } = useQuery({ queryKey: wahlSchluessel.namen(), queryFn: ladeNamen });
  const { data: protokoll = [] } = useQuery({ queryKey: wahlSchluessel.vertretungsprotokoll(groupId), queryFn: () => ladeVertretungsprotokoll(groupId) });
  const { data: abstimmungen = [] } = useQuery({ queryKey: wahlSchluessel.abstimmungen(), queryFn: ladeAbstimmungen });
  const { data: ergebnisse = [] } = useQuery({ queryKey: wahlSchluessel.ergebnisse(), queryFn: ladeErgebnisse });
  const hatStimmen = ergebnisse.some((e) => e.vote_count > 0 && abstimmungen.some((a) => a.id === e.election_id && a.group_id === groupId));

  const name = (id: string) => profile.find((p) => p.id === id)?.display_name || "Unbekannt";
  const stand = (m: (typeof mitglieder)[number]) => m.represented_by ?? (m.vote_count === 0 ? WEG : DA);
  const stimmen = mitglieder.reduce((summe, m) => summe + m.vote_count, 0);

  const aendern = useMutation({
    mutationFn: async ({ id, neu }: { id: string; neu: string }) => {
      const mitglied = mitglieder.find((m) => m.user_id === id);
      if (!mitglied) return;
      const alt = stand(mitglied);
      let aenderungen = neu === DA || neu === WEG
        ? anwesenheitsAenderungen(mitglieder, id, alt === WEG)
        : vertretungsAenderungen(mitglieder, id, neu);
      // Wer vertreten war und nun ganz fehlt, gibt die Stimme nicht zurück an sich selbst.
      if (neu === WEG) aenderungen = aenderungen?.map((a) => (a.user_id === id ? { ...a, aenderung: { vote_count: 0, represented_by: null } } : a)) ?? null;
      if (!aenderungen) return;
      // Protokolliert wird erst, wenn schon Stimmen abgegeben sind.
      await aendereStimmrechte(groupId, aenderungen, hatStimmen ? {
        action: neu === DA ? "Anwesenheit wiederhergestellt" : neu === WEG ? "Mitglied ausgetragen" : "Vertretung gesetzt",
        details: neu === DA ? `${name(id)} wurde als anwesend markiert` : neu === WEG ? `${name(id)} wurde als abwesend ausgetragen` : `${name(neu)} vertritt jetzt ${name(id)}`,
        changed_by: user!.id,
      } : null);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: wahlSchluessel.stimmberechtigteVon(groupId) });
      queryClient.invalidateQueries({ queryKey: wahlSchluessel.vertretungsprotokoll(groupId) });
      toast({ variant: "erfolg", title: "Gespeichert" });
    },
    meta: { fehler: "Nicht gespeichert" },
  });

  return (
    <Dialog open onOpenChange={(offen) => !offen && onClose()}>
      <DialogContent className="vertretung">
        <DialogHeader>
          <DialogTitle>Vertretung</DialogTitle>
          <DialogDescription>{groupTitle}, {stimmen} von {mitglieder.length} Stimmen vergeben. Wer nicht kommt, kann seine Stimme einem anderen Mitglied geben.</DialogDescription>
        </DialogHeader>
        <ul>
          {mitglieder.map((m) => {
            const fuer = mitglieder.filter((x) => x.represented_by === m.user_id).map((x) => name(x.user_id));
            const jetzt = stand(m);
            const wort = jetzt === DA ? "kommt" : jetzt === WEG ? "fehlt" : `vertreten durch ${name(jetzt)}`;
            return (
              <li key={m.id} className={jetzt === DA ? "" : "fehlt"}>
                <span><b>{name(m.user_id)}</b>{fuer.length > 0 && <small>stimmt auch für {fuer.join(" und ")} ab</small>}</span>
                {isReadOnly ? <span>{wort}</span> : (
                  <select aria-label={`${name(m.user_id)}: Teilnahme`} value={jetzt} disabled={aendern.isPending} onChange={(e) => aendern.mutate({ id: m.user_id, neu: e.target.value })}>
                    <option value={DA}>kommt</option>
                    {/* Wer für andere abstimmt, kann erst fehlen, wenn deren Stimme neu vergeben ist. */}
                    <option value={WEG} disabled={fuer.length > 0}>fehlt</option>
                    <optgroup label="Vertreten durch">
                      {mitglieder.filter((x) => x.user_id !== m.user_id && (x.vote_count > 0 || x.user_id === jetzt)).map((x) => (
                        <option key={x.user_id} value={x.user_id} disabled={fuer.length > 0 || (x.user_id !== jetzt && mitglieder.filter((y) => y.represented_by === x.user_id).length >= HOECHSTENS)}>durch {name(x.user_id)}</option>
                      ))}
                    </optgroup>
                  </select>
                )}
              </li>
            );
          })}
        </ul>
        <button type="button" className="mehr" aria-expanded={protokollOffen} onClick={() => setProtokollOffen(!protokollOffen)}>Änderungsprotokoll</button>
        {protokollOffen && (protokoll.length === 0 ? <p>Noch nichts geändert, seit die ersten Stimmen abgegeben sind.</p> : (
          <ol>
            {protokoll.map((p) => (
              <li key={p.id}><b>{p.details}</b><small>{zeitpunktDe(p.changed_at)}, {name(p.changed_by)}</small></li>
            ))}
          </ol>
        ))}
      </DialogContent>
    </Dialog>
  );
}
