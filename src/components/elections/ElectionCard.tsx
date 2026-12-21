import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Play, Square, Pencil, CheckCircle2, Plus, Minus, ChevronDown, ChevronRight } from "lucide-react";
import type { Election, ElectionResult } from "./types";
import { Hilfe } from "@/components/Hilfe";
import { ergebnisVon } from "@/lib/ergebnisBild";
import ErgebnisBildKnopf from "./ErgebnisBildKnopf";
import { Link } from "react-router-dom";
import { Gavel } from "lucide-react";
import { moduleOn, useModule } from "@/hooks/useModule";
import { loescheAbstimmungen } from "@/daten/wahlen";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  aendereAbstimmung,
  gibStimmenAb,
  kandidatenAusText,
  setzeAbstimmungsStatus,
  wahlSchluessel,
  zaehleVerbrauchteStimmen,
} from "@/daten/wahlen";

interface Props {
  election: Election;
  results: ElectionResult[];
  hasVoted: boolean;
  myVoteCount: number;
  totalMembers: number;
  totalPossibleVotes: number;
  defaultOpen?: boolean;
  /** Das Thema, zu dem die Abstimmung gehört – steht auf dem Ergebnisbild als Überschrift. */
  groupTitle?: string | null;
}

const formatTimestamp = (iso: string) => {
  const d = new Date(iso);
  return (
    d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }) +
    " " +
    d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", hour12: false })
  );
};

const ElectionCard = ({ election, results, hasVoted, myVoteCount, totalPossibleVotes, defaultOpen = true, groupTitle = null }: Props) => {
  const { user, hasPermission } = useAuth();
  const isVorstand = hasPermission("elections.manage");
  const { data: module } = useModule();
  // Einen Beschluss daraus machen geht nur mit Beschlussregister und Recht zum Erfassen.
  const kannBeschliessen = hasPermission("resolutions.manage") && moduleOn(module, "resolutions");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [expanded, setExpanded] = useState(defaultOpen);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    title: election.title,
    description: election.description || "",
    candidates: election.candidates.map((c) => c.name).join("\n"),
  });

  // Stimmen je Kandidat: { candidateId: Anzahl }
  const [voteAllocation, setVoteAllocation] = useState<Record<string, number>>({});

  const electionResults = useMemo(
    () =>
      results
        .filter((r) => r.election_id === election.id)
        .sort((a, b) => b.vote_count - a.vote_count),
    [results, election.id]
  );

  const totalVotes = useMemo(() => electionResults.reduce((sum, r) => sum + r.vote_count, 0), [electionResults]);
  const meisteStimmen = useMemo(
    () => Math.max(0, ...electionResults.map((r) => r.vote_count)),
    [electionResults],
  );

  // Jede abgegebene Stimme ist eine Zeile in votes.
  const { data: usedVotes = 0 } = useQuery({
    queryKey: wahlSchluessel.verbrauchteStimmen(election.id, user?.id),
    enabled: !!user?.id && election.status === "active",
    queryFn: () => zaehleVerbrauchteStimmen(election.id, user!.id),
  });

  // Durch Stellvertretung können nach der eigenen Abgabe neue Stimmen hinzukommen.
  const remainingVotes = Math.max(0, myVoteCount - usedVotes);

  const canVote = election.status === "active" && remainingVotes > 0;

  const allocatedTotal = useMemo(
    () => Object.values(voteAllocation).reduce((s, v) => s + v, 0),
    [voteAllocation]
  );

  // Auswahl zurücksetzen, damit keine alte Verteilung gegen ein neues Limit läuft.
  useEffect(() => {
    setVoteAllocation({});
  }, [election.id, remainingVotes]);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: wahlSchluessel.abstimmungen() });
    queryClient.invalidateQueries({ queryKey: wahlSchluessel.ergebnisse() });
    queryClient.invalidateQueries({ queryKey: wahlSchluessel.stimmen() });
    if (user?.id) queryClient.invalidateQueries({ queryKey: wahlSchluessel.verbrauchteStimmen(election.id, user.id) });
  };

  const updateStatus = useMutation({
    mutationFn: (status: string) => setzeAbstimmungsStatus(election.id, status),
    onSuccess: () => {
      invalidateAll();
      toast({ variant: "erfolg", title: "Status aktualisiert" });
    },
  });

  const castVotes = useMutation({
    mutationFn: async () => {
      if (!user) return;

      await gibStimmenAb(election.id, user.id, voteAllocation);
    },
    onSuccess: () => {
      invalidateAll();
      setVoteAllocation({});
      toast({ variant: "erfolg", title: "Stimmen abgegeben" });
    },
    onError: (err) => {
      const msg = err?.message || "Fehler bei der Stimmabgabe";
      toast({ title: msg, variant: "destructive" });
    },
  });

  const deleteElection = useMutation({
    mutationFn: async () => {
      // Derselbe Weg wie beim Löschen eines Themas, damit das Löschprotokoll stimmt.
      await loescheAbstimmungen([election], user!.id);
    },
    onSuccess: () => {
      invalidateAll();
      setShowDeleteConfirm(false);
      toast({ variant: "erfolg", title: "Abstimmung gelöscht" });
    },
    onError: () => toast({ title: "Fehler beim Löschen", variant: "destructive" }),
  });

  const saveEdit = useMutation({
    mutationFn: async () => {
      await aendereAbstimmung(election.id, {
        titel: editForm.title,
        beschreibung: editForm.description || null,
        kandidaten: kandidatenAusText(editForm.candidates),
      });
    },
    onSuccess: () => {
      invalidateAll();
      setEditing(false);
      toast({ variant: "erfolg", title: "Abstimmung aktualisiert" });
    },
    onError: () => toast({ title: "Fehler beim Speichern", variant: "destructive" }),
  });

  // Das Limit wird an prev geprüft, nicht am womöglich veralteten allocatedTotal.
  const adjustVote = (candidateId: string, delta: number) => {
    setVoteAllocation((prev) => {
      const current = prev[candidateId] || 0;
      const newVal = Math.max(0, current + delta);

      const prevTotal = Object.values(prev).reduce((s, v) => s + v, 0);

      if (delta > 0 && prevTotal >= remainingVotes) return prev;

      if (newVal === current) return prev;

      return { ...prev, [candidateId]: newVal };
    });
  };

  return (
    <div className="p-5 rounded-lg border bg-card">
      <div className="flex items-start justify-between mb-3 gap-2">
        {/* Ueberschrift und Beschreibung stehen ausserhalb des Knopfes: Ein
            Knopf darf nur Textauszeichnung enthalten, keine Ueberschrift und
            keinen Absatz. */}
        <div className="min-w-0 flex-1">
        <h3 className="font-sans font-normal">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-start gap-2 text-left w-full min-w-0"
          aria-expanded={expanded}
        >
          <span className="mt-1 text-muted-foreground shrink-0">
            {expanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
          </span>
          <span className="min-w-0">
            <span className="flex items-center gap-2 flex-wrap">
              <span className="font-serif text-lg font-semibold">{election.title}</span>
              <span
                className={`text-xs px-2 py-0.5 rounded ${
                  election.status === "active"
                    ? "bg-primary/10 text-primary"
                    : election.status === "closed"
                    ? "bg-muted text-muted-foreground"
                    : "bg-accent/20 text-accent-foreground"
                }`}
              >
                {election.status === "active" ? "Aktiv" : election.status === "closed" ? "Geschlossen" : "Entwurf"}
                {election.status === "active" && isVorstand && (
                  <span className="ml-1">({totalVotes}/{totalPossibleVotes} Stimmen)</span>
                )}
              </span>
              {election.status === "closed" && election.closed_at && (
                <span className="text-xs text-muted-foreground">{formatTimestamp(election.closed_at)}</span>
              )}
            </span>
          </span>
        </button>
        </h3>
        {election.description && <p className="text-sm text-muted-foreground mt-1 pl-7">{election.description}</p>}
        </div>

        {/* Nur der Statuswechsel steht in der Kopfzeile. Das Löschen stünde
            hier neben dem Ergebnis und ist deshalb am Fuß der geöffneten
            Karte. */}
        {isVorstand && election.status !== "closed" && (
          <div className="flex gap-1 shrink-0">
            {election.status === "draft" && (
              <>
                <button
                  onClick={() => {
                    setEditForm({
                      title: election.title,
                      description: election.description || "",
                      candidates: election.candidates.map((c) => c.name).join("\n"),
                    });
                    setEditing(true);
                  }}
                  className="p-1.5 rounded hover:bg-muted text-muted-foreground"
                  title="Bearbeiten"
                  aria-label={`„${election.title}“ bearbeiten`}
                >
                  <Pencil size={16} />
                </button>
                <button
                  onClick={() => updateStatus.mutate("active")}
                  className="p-1.5 rounded hover:bg-muted text-primary"
                  title="Starten"
                  aria-label={`„${election.title}“ starten`}
                >
                  <Play size={16} />
                </button>
              </>
            )}
            {election.status === "active" && (
              <button
                onClick={() => updateStatus.mutate("closed")}
                className="p-1.5 rounded hover:bg-muted text-destructive"
                title="Beenden"
                aria-label={`„${election.title}“ beenden`}
              >
                <Square size={16} />
              </button>
            )}
          </div>
        )}
      </div>

      {expanded && (
      <>
      {election.status === "active" && hasVoted && (
        <div className="mt-4 p-3 rounded-md bg-muted text-sm text-muted-foreground flex items-center gap-2">
          <CheckCircle2 size={16} className="text-primary" />
          {remainingVotes > 0
            ? `Du hast bereits abgestimmt. Du hast noch ${remainingVotes} zusätzliche Stimme${remainingVotes !== 1 ? "n" : ""} offen.`
            : "Du hast bereits abgestimmt. Das Ergebnis wird nach Abschluss sichtbar."}
        </div>
      )}

      {election.status === "active" && !hasVoted && myVoteCount === 0 && (
        <div className="mt-4 p-3 rounded-md bg-muted text-sm text-muted-foreground">
          Du wirst in dieser Abstimmung vertreten und kannst nicht selbst abstimmen.
        </div>
      )}

      {canVote && (
        <div className="space-y-3 mt-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium">Deine Stimmen verteilen:<Hilfe k="stimmenanzahl" /></p>
            <span
              className={`text-sm font-medium ${
                allocatedTotal === remainingVotes
                  ? "text-primary"
                  : allocatedTotal > remainingVotes
                  ? "text-destructive"
                  : "text-muted-foreground"
              }`}
            >
              {allocatedTotal} / {remainingVotes} Stimmen vergeben
            </span>
          </div>

          {election.candidates?.map((c) => {
            const count = voteAllocation[c.id] || 0;
            return (
              <div key={c.id} className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-md border">
                <span className="text-sm break-words min-w-0">{c.name}</span>
                <div className="flex items-center gap-2 shrink-0">

                  <button
                    onClick={() => adjustVote(c.id, -1)}
                    disabled={count === 0}
                    className="p-1 rounded hover:bg-muted disabled:opacity-30"
                  >
                    <Minus size={16} />
                  </button>
                  <span className="text-sm font-medium w-8 text-center">{count}</span>
                  <button
                    onClick={() => adjustVote(c.id, 1)}
                    disabled={allocatedTotal >= remainingVotes}
                    className="p-1 rounded hover:bg-muted disabled:opacity-30"
                  >
                    <Plus size={16} />
                  </button>
                </div>
              </div>
            );
          })}

          <button
            onClick={() => {
              if (allocatedTotal !== remainingVotes) {
                toast({
                  title: `Du musst genau ${remainingVotes} Stimme${remainingVotes !== 1 ? "n" : ""} vergeben`,
                  description: `Aktuell: ${allocatedTotal} von ${remainingVotes}`,
                  variant: "destructive",
                });
                return;
              }
              castVotes.mutate();
            }}
            disabled={castVotes.isPending}
            className="mt-1 px-4 py-2 text-sm rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            Stimmen abgeben
          </button>
        </div>
      )}

      {election.status === "closed" && electionResults.length > 0 && (
        <div className="mt-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">
              Ergebnis ({totalVotes} von {totalPossibleVotes} möglichen Stimmen):
            </p>
            <div className="flex flex-wrap gap-2">
              {kannBeschliessen && (
                <Link
                  to={`/intern/beschluesse?aus=${election.id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md border hover:bg-muted shrink-0"
                  title="Als Beschluss ins Register übernehmen"
                >
                  <Gavel size={14} /> Als Beschluss
                </Link>
              )}
              <ErgebnisBildKnopf
                thema={groupTitle}
                ergebnisse={[ergebnisVon(election, results, totalPossibleVotes)].filter((e) => e !== null)}
              />
            </div>
          </div>
          {electionResults.map((r) => {
            const pct = totalVotes > 0 ? Math.round((r.vote_count / totalVotes) * 100) : 0;
            // Nur die stärkste Option bekommt den vollen Farbton. Sonst sehen
            // Zustimmung und Enthaltung gleich aus und nur die Länge der
            // Balken unterscheidet sie. Bei Gleichstand stehen beide voll.
            const fuehrt = r.vote_count > 0 && r.vote_count === meisteStimmen;
            return (
              <div key={r.candidate_id} className="space-y-1">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm break-words min-w-0">{r.candidate_name}</span>
                  <span className="text-sm font-medium whitespace-nowrap shrink-0">
                    {r.vote_count} ({pct}%)
                  </span>
                </div>
                <div className="h-6 bg-muted rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${fuehrt ? "bg-primary" : "bg-primary/40"}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
      {isVorstand && (
        <div className="mt-6 pt-4 border-t">
          {showDeleteConfirm ? (
            <div className="p-3 rounded-md bg-destructive/10 border border-destructive/20 space-y-2">
              <p className="text-sm font-medium text-destructive">
                Soll diese Abstimmung wirklich gelöscht werden?
                {election.status === "closed" && " Ein Logeintrag wird erstellt."}
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => deleteElection.mutate()}
                  disabled={deleteElection.isPending}
                  className="px-3 py-1.5 text-sm rounded-md bg-destructive text-destructive-foreground hover:bg-destructive/90 disabled:opacity-50"
                >
                  Ja, löschen
                </button>
                <button onClick={() => setShowDeleteConfirm(false)} className="px-3 py-1.5 text-sm rounded-md border hover:bg-muted">
                  Abbrechen
                </button>
              </div>
            </div>
          ) : (
            <div className="flex justify-end">
              <button
                onClick={() => setShowDeleteConfirm(true)}
                className="px-3 py-1.5 text-xs rounded-md border text-destructive hover:bg-destructive/10"
              >
                Abstimmung löschen
              </button>
            </div>
          )}
        </div>
      )}
      </>
      )}

      <Dialog open={editing && election.status === "draft"} onOpenChange={setEditing}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Abstimmung bearbeiten</DialogTitle>
            <DialogDescription>Solange sie ein Entwurf ist, lässt sich alles noch ändern.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => { e.preventDefault(); if (editForm.title && editForm.candidates) saveEdit.mutate(); }}
            className="space-y-4"
          >
            <div className="space-y-1">
              <Label htmlFor={`titel-${election.id}`}>Titel</Label>
              <Input
                id={`titel-${election.id}`}
                value={editForm.title}
                onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`beschreibung-${election.id}`}>Beschreibung (freiwillig)</Label>
              <Textarea
                id={`beschreibung-${election.id}`}
                value={editForm.description}
                onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                className="min-h-[60px]"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`optionen-${election.id}`}>Kandidaten oder Optionen, eine je Zeile</Label>
              <Textarea
                id={`optionen-${election.id}`}
                value={editForm.candidates}
                onChange={(e) => setEditForm({ ...editForm, candidates: e.target.value })}
                className="min-h-[100px]"
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(false)}>Abbrechen</Button>
              <Button type="submit" disabled={!editForm.title || !editForm.candidates || saveEdit.isPending}>Speichern</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ElectionCard;
