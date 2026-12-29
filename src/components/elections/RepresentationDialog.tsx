import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { X, History, UserX, UserCheck } from "lucide-react";
import {
  aendereStimmrechte,
  anwesenheitsAenderungen,
  ladeNamen,
  ladeStimmberechtigteVon,
  ladeVertretungsprotokoll,
  themaHatStimmen,
  vertretungsAenderungen,
  wahlSchluessel,
} from "@/daten/wahlen";
import { zeitpunktDe } from "@/lib/datum";

interface Props {
  groupId: string;
  groupTitle: string;
  isReadOnly: boolean;
  onClose: () => void;
}

const RepresentationDialog = ({ groupId, groupTitle, isReadOnly, onClose }: Props) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const frisch = () => {
    queryClient.invalidateQueries({ queryKey: wahlSchluessel.stimmberechtigteVon(groupId) });
    queryClient.invalidateQueries({ queryKey: wahlSchluessel.vertretungsprotokoll(groupId) });
  };
  const [showLog, setShowLog] = useState(false);

  const { data: members = [] } = useQuery({
    queryKey: wahlSchluessel.stimmberechtigteVon(groupId),
    queryFn: () => ladeStimmberechtigteVon(groupId),
  });

  // Dieselben Namen für die Liste und fürs Protokoll.
  const { data: profiles = [] } = useQuery({
    queryKey: wahlSchluessel.namen(),
    queryFn: ladeNamen,
  });

  const { data: logEntries = [] } = useQuery({
    queryKey: wahlSchluessel.vertretungsprotokoll(groupId),
    queryFn: () => ladeVertretungsprotokoll(groupId),
  });

  const { data: hasVotes = false } = useQuery({
    queryKey: wahlSchluessel.themaHatStimmen(groupId),
    queryFn: () => themaHatStimmen(groupId),
  });

  const getName = (userId: string) =>
    profiles.find((p) => p.id === userId)?.display_name || "Unbekannt";

  const getRepresentedUsers = (userId: string) =>
    members.filter((m) => m.represented_by === userId);

  const setRepresentation = useMutation({
    mutationFn: async ({ representedUserId, representativeId }: { representedUserId: string; representativeId: string | null }) => {
      const aenderungen = vertretungsAenderungen(members, representedUserId, representativeId);
      if (!aenderungen) return;

      const oldRepresentative = members.find((m) => m.user_id === representedUserId)?.represented_by;
      const representedName = getName(representedUserId);

      // Protokolliert wird erst, wenn schon Stimmen abgegeben sind.
      await aendereStimmrechte(
        groupId,
        aenderungen,
        hasVotes
          ? {
              action: representativeId ? "Vertretung gesetzt" : "Vertretung entfernt",
              details: representativeId
                ? `${getName(representativeId)} vertritt jetzt ${representedName}`
                : `Vertretung für ${representedName} wurde entfernt (vorher: ${oldRepresentative ? getName(oldRepresentative) : "-"})`,
              changed_by: user!.id,
            }
          : null,
      );
    },
    onSuccess: () => {
      frisch();
      toast({ variant: "erfolg", title: "Vertretung aktualisiert" });
    },
  });

  // Abwesend heißt vote_count 0 ohne represented_by und zählt nicht zu den
  // möglichen Stimmen – anders als vertreten (vote_count 0 mit represented_by).
  const toggleAbsent = useMutation({
    mutationFn: async ({ memberId, currentlyAbsent }: { memberId: string; currentlyAbsent: boolean }) => {
      const aenderungen = anwesenheitsAenderungen(members, memberId, currentlyAbsent);
      if (!aenderungen) return;

      await aendereStimmrechte(
        groupId,
        aenderungen,
        hasVotes
          ? {
              action: currentlyAbsent ? "Anwesenheit wiederhergestellt" : "Mitglied ausgetragen",
              details: currentlyAbsent
                ? `${getName(memberId)} wurde als anwesend markiert`
                : `${getName(memberId)} wurde als abwesend ausgetragen`,
              changed_by: user!.id,
            }
          : null,
      );
    },
    onSuccess: () => {
      frisch();
      toast({ variant: "erfolg", title: "Anwesenheit aktualisiert" });
    },
  });

  return (
    <Dialog open onOpenChange={(offen) => !offen && onClose()}>
      <DialogContent className="flex max-w-3xl flex-col gap-0 overflow-hidden p-0">
        <div className="flex items-center justify-between gap-2 border-b p-4 pr-12">
          <DialogTitle className="font-serif">Stellvertretung – {groupTitle}</DialogTitle>
          <button
            onClick={() => setShowLog(!showLog)}
            className="p-1.5 rounded hover:bg-muted text-muted-foreground"
            aria-label="Änderungsprotokoll"
            aria-pressed={showLog}
            title="Änderungsprotokoll"
          >
            <History size={18} />
          </button>
        </div>

        <div className="overflow-auto flex-1 p-4">
          {showLog ? (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold">Änderungsprotokoll</h3>
              {logEntries.length === 0 ? (
                <p className="text-sm text-muted-foreground">Keine Änderungen protokolliert.</p>
              ) : (
                <div className="space-y-2">
                  {logEntries.map((entry) => (
                    <div key={entry.id} className="p-3 rounded border bg-card text-sm">
                      <div className="flex justify-between items-start">
                        <div>
                          <span className="font-medium">{entry.action}</span>
                          <p className="text-muted-foreground mt-0.5">{entry.details}</p>
                        </div>
                        <span className="text-xs text-muted-foreground whitespace-nowrap ml-3">
                          {zeitpunktDe(entry.changed_at)}
                          <br />von {getName(entry.changed_by)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              <DialogDescription className="mb-3">
                Wer nicht da sein kann, überträgt seine Stimme an ein anwesendes
                Mitglied. Die Vertretung stimmt dann zusätzlich zu ihrer eigenen
                Stimme mit ab. Jede Änderung landet im Protokoll oben rechts.
              </DialogDescription>
              <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-2 px-2 font-medium">Name</th>
                  <th className="text-center py-2 px-2 font-medium w-24">Stimmen</th>
                  <th className="text-left py-2 px-2 font-medium">Vertretung für</th>
                </tr>
              </thead>
              <tbody>
                {members.map((member) => {
                  const representedUsers = getRepresentedUsers(member.user_id);
                  const isRepresented = !!member.represented_by;
                  const isAbsent = member.vote_count === 0 && !member.represented_by;

                  return (
                    <tr key={member.id} className={`border-b ${(isRepresented || isAbsent) ? "opacity-50" : ""}`}>
                      <td className="py-2 px-2">
                        <div className="flex items-center gap-2">
                          <span>{getName(member.user_id)}</span>
                          {isAbsent && (
                            <span className="text-xs px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                              abwesend
                            </span>
                          )}
                          {isRepresented && (
                            <span className="text-xs text-muted-foreground">
                              (vertreten durch {getName(member.represented_by!)})
                            </span>
                          )}
                          {!isReadOnly && (
                            <button
                              onClick={() => toggleAbsent.mutate({ memberId: member.user_id, currentlyAbsent: isAbsent })}
                              className="ml-auto p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground"
                              title={
                                isAbsent || isRepresented
                                  ? "Als anwesend eintragen (Vertretung wird aufgehoben)"
                                  : "Als abwesend austragen"
                              }
                            >
                              {(isAbsent || isRepresented) ? <UserCheck size={15} /> : <UserX size={15} />}
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="text-center py-2 px-2 font-medium">{member.vote_count}</td>
                      <td className="py-2 px-2">
                        {representedUsers.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {representedUsers.map((ru) => (
                              <span key={ru.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-primary/10 text-xs">
                                {getName(ru.user_id)}
                                {!isReadOnly && (
                                  <button
                                    onClick={() => setRepresentation.mutate({
                                      representedUserId: ru.user_id,
                                      representativeId: null,
                                    })}
                                    className="text-destructive hover:text-destructive/80"
                                    aria-label={`Vertretung für ${getName(ru.user_id)} aufheben`}
                                  >
                                    <X size={12} />
                                  </button>
                                )}
                              </span>
                            ))}
                          </div>
                        ) : null}
                        {!isReadOnly && !isRepresented && !isAbsent && (
                          <select
                            className="mt-1 text-xs rounded border border-input bg-background px-2 py-1"
                            aria-label={`Vertretung durch ${getName(member.user_id)} hinzufügen`}
                            value=""
                            onChange={(e) => {
                              if (e.target.value) {
                                setRepresentation.mutate({
                                  representedUserId: e.target.value,
                                  representativeId: member.user_id,
                                });
                              }
                            }}
                          >
                            <option value="">+ Vertretung hinzufügen</option>
                            {members
                            .filter((m) => m.user_id !== member.user_id && !m.represented_by && m.vote_count > 0)
                              .map((m) => (
                                <option key={m.user_id} value={m.user_id}>
                                  {getName(m.user_id)}
                                </option>
                              ))}
                          </select>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              </table>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default RepresentationDialog;
