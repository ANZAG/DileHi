import { useState, useEffect } from "react";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Plus, FolderPlus, RefreshCw, Users, Lock, ChevronDown, ChevronRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import ElectionCard from "@/components/elections/ElectionCard";
import ErgebnisBildKnopf from "@/components/elections/ErgebnisBildKnopf";
import { ergebnisVon } from "@/lib/ergebnisBild";
import RepresentationDialog from "@/components/elections/RepresentationDialog";
import type { Election } from "@/components/elections/types";
import { SEITE } from "@/lib/layout";
import { loescheAbstimmungen } from "@/daten/wahlen";
import {
  kandidatenAusText,
  ladeAbstimmungen,
  ladeErgebnisse,
  ladeMeineStimmen,
  ladeStimmberechtigte,
  ladeThemen,
  legeAbstimmungAn,
  legeThemaAn,
  loescheThema,
  schliesseThema,
  wahlSchluessel,
} from "@/daten/wahlen";
import { NeuHier } from "@/components/onboarding/NeuHier";
import { Seitenkopf } from "@/components/intern/Seitenkopf";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

/**
 * Datum für die Themenzeile. Themen heißen oft gleich ("Antrag auf Aufnahme in
 * den Verein"); erst das Datum sagt, welche Versammlung gemeint ist. Die Uhrzeit
 * hilft beim Unterscheiden nicht und bleibt weg.
 */
const themenDatum = (iso: string) =>
  new Date(iso).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });

const Elections = () => {
  const { user, hasPermission } = useAuth();
  const isVorstand = hasPermission("elections.manage");
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [showGroupForm, setShowGroupForm] = useState(false);
  const [groupForm, setGroupForm] = useState({ title: "" });
  const [showElectionForm, setShowElectionForm] = useState<string | null>(null);
  const [electionForm, setElectionForm] = useState({ title: "", description: "", candidates: "" });
  const [representationGroupId, setRepresentationGroupId] = useState<string | null>(null);
  const [groupOpen, setGroupOpen] = useState<Record<string, boolean>>({});
  const isGroupOpen = (id: string, idx: number) => groupOpen[id] ?? idx === 0;
  const toggleGroup = (id: string, idx: number) =>
    setGroupOpen((prev) => ({ ...prev, [id]: !(prev[id] ?? idx === 0) }));

  useEffect(() => {
    const channel = supabase
      .channel("elections-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "elections" }, () => {
        queryClient.invalidateQueries({ queryKey: wahlSchluessel.abstimmungen() });
        queryClient.invalidateQueries({ queryKey: wahlSchluessel.ergebnisse() });
        queryClient.invalidateQueries({ queryKey: wahlSchluessel.stimmen() });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "votes" }, () => {
        queryClient.invalidateQueries({ queryKey: wahlSchluessel.ergebnisse() });
        queryClient.invalidateQueries({ queryKey: wahlSchluessel.stimmen() });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "group_members" }, () => {
        queryClient.invalidateQueries({ queryKey: wahlSchluessel.stimmberechtigte() });
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [queryClient]);

  const { data: groups = [], isLoading: loadingGroups } = useQuery({
    queryKey: wahlSchluessel.themen(),
    queryFn: ladeThemen,
  });

  const { data: elections = [], isLoading: loadingElections } = useQuery({
    queryKey: wahlSchluessel.abstimmungen(),
    queryFn: ladeAbstimmungen,
  });

  const { data: results = [] } = useQuery({
    queryKey: wahlSchluessel.ergebnisse(),
    queryFn: ladeErgebnisse,
  });

  // Schlägt eine der beiden Abfragen fehl, bleibt die Liste leer.
  const { data: myVotes = [] } = useQuery({
    queryKey: wahlSchluessel.meineStimmen(user?.id),
    queryFn: () => (user ? ladeMeineStimmen(user.id) : []),
  });

  const { data: allGroupMembers = [] } = useQuery({
    queryKey: wahlSchluessel.stimmberechtigte(),
    queryFn: ladeStimmberechtigte,
  });

  const hasVotedInElection = (electionId: string) =>
    myVotes.some((v) => v.election_id === electionId);

  const getMyVoteCount = (election: Election) => {
    if (!user || !election.group_id) return 1;
    const member = allGroupMembers.find(
      (m) => m.group_id === election.group_id && m.user_id === user.id
    );
    return member ? member.vote_count : 1;
  };

  const getTotalPossibleVotes = (groupId: string | null) => {
    if (!groupId) return allGroupMembers.length || 1;
    const members = allGroupMembers.filter((m) => m.group_id === groupId);
    return members.reduce((sum, m) => sum + m.vote_count, 0) || 1;
  };

  const getTotalMembers = (groupId: string | null) => {
    if (!groupId) return 1;
    return allGroupMembers.filter((m) => m.group_id === groupId && m.vote_count > 0).length;
  };

  const createGroup = useMutation({
    mutationFn: () => legeThemaAn(groupForm.title, user!.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: wahlSchluessel.themen() });
      queryClient.invalidateQueries({ queryKey: wahlSchluessel.stimmberechtigte() });
      setShowGroupForm(false);
      setGroupForm({ title: "" });
      toast({ variant: "erfolg", title: "Thema erstellt" });
    },
    onError: () => {
      // Das Thema kann schon angelegt sein, wenn erst das Eintragen der
      // Mitglieder scheitert – dann soll es wenigstens in der Liste stehen.
      queryClient.invalidateQueries({ queryKey: wahlSchluessel.themen() });
      queryClient.invalidateQueries({ queryKey: wahlSchluessel.stimmberechtigte() });
      toast({ title: "Fehler", variant: "destructive" });
    },
  });

  const createElection = useMutation({
    mutationFn: (groupId: string) =>
      legeAbstimmungAn({
        titel: electionForm.title,
        beschreibung: electionForm.description || null,
        kandidaten: kandidatenAusText(electionForm.candidates),
        themaId: groupId,
        userId: user!.id,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: wahlSchluessel.abstimmungen() });
      setShowElectionForm(null);
      setElectionForm({ title: "", description: "", candidates: "" });
      toast({ variant: "erfolg", title: "Abstimmung erstellt" });
    },
    onError: () => toast({ title: "Fehler", variant: "destructive" }),
  });

  const closeGroup = useMutation({
    mutationFn: (groupId: string) =>
      schliesseThema(
        groupId,
        elections.filter((e) => e.group_id === groupId && e.status === "active").map((e) => e.id),
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: wahlSchluessel.themen() });
      queryClient.invalidateQueries({ queryKey: wahlSchluessel.abstimmungen() });
      queryClient.invalidateQueries({ queryKey: wahlSchluessel.ergebnisse() });
      toast({ variant: "erfolg", title: "Thema geschlossen" });
    },
    onError: () => toast({ title: "Fehler", variant: "destructive" }),
  });

  const deleteGroup = useMutation({
    mutationFn: async (groupId: string) => {
      // Erst die Abstimmungen einzeln löschen: Die Kaskade der Datenbank
      // hinterließe keinen Eintrag im Löschprotokoll.
      await loescheAbstimmungen(
        elections.filter((e) => e.group_id === groupId),
        user!.id,
      );
      await loescheThema(groupId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: wahlSchluessel.themen() });
      queryClient.invalidateQueries({ queryKey: wahlSchluessel.abstimmungen() });
      toast({ variant: "erfolg", title: "Thema gelöscht" });
    },
    onError: () => toast({ title: "Fehler beim Löschen", variant: "destructive" }),
  });

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: wahlSchluessel.abstimmungen() });
    queryClient.invalidateQueries({ queryKey: wahlSchluessel.ergebnisse() });
    queryClient.invalidateQueries({ queryKey: wahlSchluessel.stimmen() });
    queryClient.invalidateQueries({ queryKey: wahlSchluessel.themen() });
    queryClient.invalidateQueries({ queryKey: wahlSchluessel.stimmberechtigte() });
    toast({ variant: "erfolg", title: "Aktualisiert" });
  };

  const isLoading = loadingGroups || loadingElections;

  const visibleElections = isVorstand
    ? elections
    : elections.filter((e) => e.status !== "draft");

  const getGroupElections = (groupId: string) =>
    visibleElections.filter((e) => e.group_id === groupId);

  const ungroupedElections = visibleElections.filter((e) => !e.group_id);

  const representationGroup = groups.find((g) => g.id === representationGroupId);

  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <Seitenkopf
          titel="Abstimmungen"
          tour="abstimmungen"
          aktion={isVorstand && (
            <Button size="sm" data-tour="knopf-neues-thema" onClick={() => setShowGroupForm(true)}>
              <FolderPlus size={16} /> Neues Thema
            </Button>
          )}
          weitere={[{ label: "Aktualisieren", icon: RefreshCw, onSelect: refreshAll }]}
        />
        <NeuHier
          tour="abstimmungen"
          text="Neu hier? Kurz erklärt, wie Themen, Abstimmungen und Stellvertretungen zusammenhängen."
        />

        {isLoading ? (
          <div className="text-center text-muted-foreground py-12">Laden …</div>
        ) : groups.length === 0 && ungroupedElections.length === 0 ? (
          <div className="text-center text-muted-foreground py-12">Noch keine Abstimmungen.</div>
        ) : (
          <div className="space-y-8">
            {groups.map((group, gIdx) => {
              const groupElections = getGroupElections(group.id);
              const isClosed = group.status === "closed";
              if (!isVorstand && groupElections.length === 0) return null;
              const open = isGroupOpen(group.id, gIdx);
              // Alle geschlossenen Abstimmungen des Themas in einem Bild, etwa
              // für das Protokoll einer JHV mit mehreren Wahlen.
              const ergebnisseDesThemas = groupElections
                .map((e) => ergebnisVon(e, results, getTotalPossibleVotes(e.group_id)))
                .filter((e) => e !== null);

              return (
                <div key={group.id} className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    {/* Die Überschrift steht aussen: Ein `h2` im Knopf ist
                        kein zulaessiger Inhalt und faellt in manchen
                        Vorlesewerkzeugen aus der Gliederung. */}
                    <h2 className="min-w-0 font-sans font-normal">
                      <button
                        onClick={() => toggleGroup(group.id, gIdx)}
                        aria-expanded={open}
                        aria-controls={`thema-${group.id}`}
                        className="flex items-center gap-2 flex-wrap text-left group/btn"
                      >
                        {open ? (
                          <ChevronDown size={20} className="text-muted-foreground shrink-0" />
                        ) : (
                          <ChevronRight size={20} className="text-muted-foreground shrink-0" />
                        )}
                        <span className="font-serif text-lg sm:text-xl font-bold group-hover/btn:text-primary transition-colors">{group.title}</span>
                        {isClosed ? (
                          <span className="text-xs px-2 py-0.5 rounded bg-muted text-muted-foreground flex items-center gap-1">
                            <Lock size={12} /> Geschlossen
                            {group.closed_at && ` ${themenDatum(group.closed_at)}`}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            angelegt {themenDatum(group.created_at)}
                          </span>
                        )}
                        {!open && groupElections.length > 0 && (
                          <span className="text-xs text-muted-foreground">({groupElections.length})</span>
                        )}
                      </button>
                    </h2>
                    <div className="flex gap-2 flex-wrap">
                      <ErgebnisBildKnopf
                        thema={group.title}
                        ergebnisse={ergebnisseDesThemas}
                        label={ergebnisseDesThemas.length === 1 ? "Ergebnis als Bild" : "Ergebnisse als Bild"}
                      />
                      {isVorstand && (
                        <>
                          <button
                            data-tour="knopf-stellvertretung"
                            onClick={() => setRepresentationGroupId(group.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md border hover:bg-muted"
                            title="Stellvertretung"
                          >
                            <Users size={14} /> <span className="hidden sm:inline">Stellvertretung</span><span className="sm:hidden">Vertr.</span>
                          </button>
                          {!isClosed && (
                            <>
                              <button
                                onClick={() => setShowElectionForm(group.id)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md bg-primary text-primary-foreground hover:bg-primary/90"
                              >
                                <Plus size={14} /> Abstimmung
                              </button>
                              <button
                                onClick={() => closeGroup.mutate(group.id)}
                                className="px-3 py-1.5 text-xs rounded-md border text-destructive hover:bg-destructive/10"
                              >
                                Schließen
                              </button>
                            </>
                          )}
                          {groupElections.length === 0 && (
                            <button
                              onClick={() => deleteGroup.mutate(group.id)}
                              className="px-3 py-1.5 text-xs rounded-md border text-destructive hover:bg-destructive/10"
                            >
                              Löschen
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {open && <div id={`thema-${group.id}`} className="space-y-3">
                  {groupElections.length === 0 ? (
                    <p className="text-sm text-muted-foreground italic pl-1">Noch keine Abstimmungen in diesem Thema.</p>
                  ) : (
                    <div className="space-y-3 pl-4 border-l-2 border-primary/20">
                      {groupElections.map((election, idx) => (
                        <ElectionCard
                          key={election.id}
                          election={election}
                          results={results}
                          hasVoted={hasVotedInElection(election.id)}
                          myVoteCount={getMyVoteCount(election)}
                          totalMembers={getTotalMembers(election.group_id)}
                          totalPossibleVotes={getTotalPossibleVotes(election.group_id)}
                          groupTitle={group.title}
                          defaultOpen={idx === 0}
                        />
                      ))}
                    </div>
                  )}
                  </div>}
                </div>
              );
            })}

            {/* Abstimmungen ohne Thema aus älteren Daten */}
            {ungroupedElections.length > 0 && (
              <div className="space-y-3">
                {groups.length > 0 && (
                  <h2 className="font-serif text-xl font-bold text-muted-foreground">Sonstige</h2>
                )}
                <div className="space-y-3">
                  {ungroupedElections.map((election, idx) => (
                    <ElectionCard
                      key={election.id}
                      election={election}
                      results={results}
                      hasVoted={hasVotedInElection(election.id)}
                      myVoteCount={1}
                      totalMembers={1}
                      totalPossibleVotes={1}
                      defaultOpen={idx === 0}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <Dialog open={showGroupForm} onOpenChange={setShowGroupForm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Neues Thema</DialogTitle>
            <DialogDescription>
              Alle registrierten Mitglieder kommen mit je einer Stimme hinzu.
              Stellvertretungen lassen sich danach einrichten.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => { e.preventDefault(); if (groupForm.title) createGroup.mutate(); }}
            className="space-y-4"
          >
            <div className="space-y-1">
              <Label htmlFor="thema-titel">Titel</Label>
              <Input
                id="thema-titel"
                placeholder="z. B. JHV 2026"
                value={groupForm.title}
                onChange={(e) => setGroupForm({ ...groupForm, title: e.target.value })}
                required
              />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={!groupForm.title || createGroup.isPending}>Erstellen</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!showElectionForm} onOpenChange={(o) => !o && setShowElectionForm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Neue Abstimmung</DialogTitle>
            <DialogDescription>
              {groups.find((g) => g.id === showElectionForm)?.title ?? ""}
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (showElectionForm && electionForm.title && electionForm.candidates) createElection.mutate(showElectionForm);
            }}
            className="space-y-4"
          >
            <div className="space-y-1">
              <Label htmlFor="abstimmung-titel">Titel</Label>
              <Input
                id="abstimmung-titel"
                value={electionForm.title}
                onChange={(e) => setElectionForm({ ...electionForm, title: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="abstimmung-beschreibung">Beschreibung (freiwillig)</Label>
              <Textarea
                id="abstimmung-beschreibung"
                value={electionForm.description}
                onChange={(e) => setElectionForm({ ...electionForm, description: e.target.value })}
                className="min-h-[60px]"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="abstimmung-optionen">Kandidaten oder Optionen, eine je Zeile</Label>
              <Textarea
                id="abstimmung-optionen"
                value={electionForm.candidates}
                onChange={(e) => setElectionForm({ ...electionForm, candidates: e.target.value })}
                className="min-h-[100px]"
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="submit"
                disabled={!electionForm.title || !electionForm.candidates || createElection.isPending}
              >
                Erstellen
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {representationGroupId && representationGroup && (
        <RepresentationDialog
          groupId={representationGroupId}
          groupTitle={representationGroup.title}
          isReadOnly={representationGroup.status === "closed"}
          onClose={() => setRepresentationGroupId(null)}
        />
      )}
    </div>
  );
};

export default Elections;
