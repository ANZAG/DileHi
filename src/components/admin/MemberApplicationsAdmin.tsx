import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { aufnahmeSchluessel, entscheideAntrag, ladeAntraege, type Antrag } from "@/daten/aufnahme";
import { mitgliedSchluessel } from "@/daten/mitglieder";
import { invokeFunction } from "@/lib/functionError";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Check, X, Clock, CheckCircle2, XCircle, ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { format, parseISO } from "date-fns";
import { de } from "date-fns/locale";
import { useDefaultRole } from "@/hooks/useDefaultRole";
import EinladungWeitergeben, { type EinladungsAntwort } from "./EinladungWeitergeben";

const statusBadge = (status: string) => {
  switch (status) {
    case "pending":
      return <Badge variant="secondary" className="gap-1"><Clock size={10} /> Ausstehend</Badge>;
    case "approved":
      return <Badge className="gap-1 bg-zustand-gut-flaeche text-zustand-gut hover:bg-zustand-gut-flaeche"><CheckCircle2 size={10} /> Genehmigt</Badge>;
    case "rejected":
      return <Badge variant="destructive" className="gap-1"><XCircle size={10} /> Abgelehnt</Badge>;
    default:
      return <Badge variant="outline">{status}</Badge>;
  }
};

/** Die Zusatzantworten in einer Form, die sich anzeigen laesst. */
function zusatzAngaben(roh: unknown): [string, { label: string; wert: unknown }][] {
  if (!roh || typeof roh !== "object" || Array.isArray(roh)) return [];
  return Object.entries(roh as Record<string, unknown>)
    .filter(([, e]) => e && typeof e === "object" && "wert" in (e as object))
    .map(([id, e]) => [id, e as { label: string; wert: unknown }]);
}

const formatDate = (d: string | null) => {
  if (!d) return "–";
  try { return format(parseISO(d), "dd.MM.yyyy", { locale: de }); } catch { return d; }
};

const intervalLabel = (v: string) =>
  v === "halbjaehrlich" ? "Halbjährlich" : "Jährlich";

const MemberApplicationsAdmin = () => {
  // Welche Rolle ein angenommener Antrag bekommt, steht in den Einstellungen –
  // „mitglied“ gibt es in einer Installation mit eigenen Rollennamen womoeglich
  // gar nicht.
  const defaultRole = useDefaultRole();
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<Antrag | null>(null);
  const [rejectNotes, setRejectNotes] = useState("");
  const [showReject, setShowReject] = useState(false);
  const [aufnehmenFragen, setAufnehmenFragen] = useState(false);
  const [showPending, setShowPending] = useState(true);
  const [showOther, setShowOther] = useState(false);
  const [offeneEinladung, setOffeneEinladung] = useState<
    { email: string; link: string; grund: string | null } | null
  >(null);

  const { data: applications = [], isLoading } = useQuery({
    queryKey: aufnahmeSchluessel.antraege(),
    queryFn: ladeAntraege,
  });

  const pending = applications.filter((a) => a.status === "pending");
  const processed = applications.filter((a) => a.status !== "pending");

  const approveMutation = useMutation({
    mutationFn: async (app: Antrag) => {
      // Die Edge Function erzeugt dabei auch das PDF, füllt das Profil vor und
      // hängt den Antrag an das Mitglied.
      const antwort = await invokeFunction<EinladungsAntwort>("invite-member", {
        body: { email: app.email, role: defaultRole, applicationId: app.id },
      });

      await entscheideAntrag(app.id, { status: "approved", von: user?.id });
      return antwort;
    },
    onSuccess: (antwort, app) => {
      queryClient.invalidateQueries({ queryKey: aufnahmeSchluessel.antraege() });
      queryClient.invalidateQueries({ queryKey: mitgliedSchluessel.liste() });
      setSelected(null);
      if (antwort?.einladung) {
        // Der Antrag ist genehmigt, nur die Mail ging nicht raus. Der Link
        // bleibt stehen, bis er weitergegeben ist – er wird nicht noch einmal
        // erzeugt.
        setOffeneEinladung({ email: app.email, link: antwort.einladung, grund: antwort.mailFehler ?? null });
        toast({
          variant: "erfolg",
          title: "Antrag genehmigt",
          description: "Die Einladung ging nicht raus – der Link steht unten zum Weitergeben.",
        });
        return;
      }
      setOffeneEinladung(null);
      toast({
        variant: "erfolg",
        title: "Antrag genehmigt",
        description: `${app.first_name} ${app.last_name} wurde eingeladen, das Profil befüllt und der Antrag als PDF im Profil hinterlegt.`,
      });
    },
    onError: (e) => toast({ title: "Fehler", description: e.message, variant: "destructive" }),
  });

  const rejectMutation = useMutation({
    mutationFn: async (app: Antrag) => {
      await entscheideAntrag(app.id, { status: "rejected", von: user?.id, vermerk: rejectNotes || null });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: aufnahmeSchluessel.antraege() });
      setSelected(null);
      setShowReject(false);
      setRejectNotes("");
      toast({ title: "Antrag abgelehnt" });
    },
    onError: (e) => toast({ title: "Fehler", description: e.message, variant: "destructive" }),
  });

  if (isLoading) return <div className="text-sm text-muted-foreground py-6">Lade Anträge…</div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between p-3 rounded-lg bg-muted/40 border">
        <span className="text-sm text-muted-foreground">Hier stellen Interessierte ihren Antrag:</span>
        <a
          href="/mitglied-werden"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-sm text-primary hover:underline"
        >
          /mitglied-werden <ExternalLink size={12} />
        </a>
      </div>

      {offeneEinladung ? (
        <EinladungWeitergeben
          email={offeneEinladung.email}
          link={offeneEinladung.link}
          grund={offeneEinladung.grund}
        />
      ) : null}

      {applications.length === 0 ? (
        <div className="text-center py-10 text-sm text-muted-foreground">
          Noch keine Anträge eingegangen. Sobald jemand das Formular „Mitglied werden“ abschickt, steht der Antrag hier.
        </div>
      ) : pending.length === 0 ? (
        // Sind alle Anträge bearbeitet, stand hier sonst nur „Bearbeitet (2)“
        // und kein Wort dazu, dass nichts mehr wartet.
        <div className="text-center py-10 text-sm text-muted-foreground">
          Zurzeit wartet kein Antrag auf Prüfung.
        </div>
      ) : null}

      {pending.length > 0 && (
        <div>
          <button
            onClick={() => setShowPending((v) => !v)}
            aria-expanded={showPending}
            className="flex items-center gap-2 w-full text-left text-sm font-semibold mb-2 py-1"
          >
            <Clock size={14} className="text-zustand-warnung" />
            Ausstehend ({pending.length})
            {showPending ? <ChevronUp size={14} className="ml-auto" /> : <ChevronDown size={14} className="ml-auto" />}
          </button>
          {showPending && (
            <div className="space-y-2">
              {pending.map((app) => (
                <button
                  key={app.id}
                  onClick={() => { setSelected(app); setShowReject(false); setRejectNotes(""); }}
                  className="w-full text-left p-3 rounded-lg border bg-card hover:border-primary/50 transition-colors"
                >
                  <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                    <div className="min-w-0">
                      <span className="text-sm font-medium block truncate">{app.first_name} {app.last_name}</span>
                      <span className="text-xs text-muted-foreground block truncate">{app.email}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {statusBadge(app.status)}
                      <span className="text-xs text-muted-foreground">{formatDate(app.created_at)}</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {processed.length > 0 && (
        <div>
          <button
            onClick={() => setShowOther((v) => !v)}
            aria-expanded={showOther}
            className="flex items-center gap-2 w-full text-left text-sm font-semibold text-muted-foreground mb-2 py-1 border-t pt-4"
          >
            Bearbeitet ({processed.length})
            {showOther ? <ChevronUp size={14} className="ml-auto" /> : <ChevronDown size={14} className="ml-auto" />}
          </button>
          {showOther && (
            <div className="space-y-2">
              {processed.map((app) => (
                <button
                  key={app.id}
                  onClick={() => { setSelected(app); setShowReject(false); setRejectNotes(""); }}
                  className="w-full text-left p-3 rounded-lg border bg-card hover:border-primary/50 transition-colors opacity-75"
                >
                  <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                    <div className="min-w-0">
                      <span className="text-sm font-medium block truncate">{app.first_name} {app.last_name}</span>
                      <span className="text-xs text-muted-foreground block truncate">{app.email}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {statusBadge(app.status)}
                      <span className="text-xs text-muted-foreground">{formatDate(app.created_at)}</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <Dialog
        open={!!selected}
        onOpenChange={(open) => {
          if (open) return;
          setSelected(null);
          setAufnehmenFragen(false);
        }}
      >
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {selected?.first_name} {selected?.last_name}
              {selected && statusBadge(selected.status)}
            </DialogTitle>
            <DialogDescription>
              Eingegangen am {formatDate(selected?.created_at ?? null)}
            </DialogDescription>
          </DialogHeader>

          {selected && (
            <div className="space-y-4 text-sm">
              <div>
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Persönliche Daten</h4>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                  {selected.salutation && <><span className="text-muted-foreground">Anrede</span><span>{selected.salutation}</span></>}
                  <span className="text-muted-foreground">Name</span>
                  <span>{selected.first_name} {selected.last_name}</span>
                  <span className="text-muted-foreground">E-Mail</span>
                  <span className="break-all">{selected.email}</span>
                  {selected.phone && <><span className="text-muted-foreground">Telefon</span><span>{selected.phone}</span></>}
                  <span className="text-muted-foreground">Geburtsdatum</span>
                  <span>{formatDate(selected.birthdate)}</span>
                  <span className="text-muted-foreground">Adresse</span>
                  <span>{selected.street}, {selected.zip} {selected.city}</span>
                </div>
              </div>

              {/* Die Zusatzfragen stehen sonst erst im gedruckten Antrag. */}
              {zusatzAngaben(selected.extra).length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                    Weitere Angaben
                  </h4>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                    {zusatzAngaben(selected.extra).map(([id, eintrag]) => (
                      <div key={id} className="contents">
                        <span className="text-muted-foreground">{eintrag.label}</span>
                        <span className="break-words">
                          {Array.isArray(eintrag.wert)
                            ? eintrag.wert.join(", ")
                            : typeof eintrag.wert === "boolean"
                            ? (eintrag.wert ? "ja" : "nein")
                            : String(eintrag.wert ?? "")}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Mitgliedschaft</h4>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                  <span className="text-muted-foreground">Beitragseinzug</span>
                  <span>{intervalLabel(selected.contribution_interval)}</span>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Einverständnis</h4>
                <div className="space-y-1">
                  {[
                    { ok: selected.statutes_accepted, label: "Satzung anerkannt" },
                    { ok: selected.data_processing_accepted, label: "Datenschutz zugestimmt" },
                  ].map(({ ok, label }) => (
                    <div key={label} className="flex items-center gap-2">
                      {ok
                        ? <Check size={14} className="text-zustand-gut" />
                        : <X size={14} className="text-destructive" />}
                      <span className={ok ? "" : "text-destructive"}>{label}</span>
                    </div>
                  ))}
                </div>
              </div>

              {selected.review_notes && (
                <div className="p-3 rounded bg-muted/50">
                  <span className="text-xs font-semibold text-muted-foreground block mb-1">Ablehnungsnotiz</span>
                  <p className="text-sm">{selected.review_notes}</p>
                </div>
              )}

              {showReject && selected.status === "pending" && (
                <div className="space-y-2 border rounded-lg p-3">
                  <label htmlFor="ablehnung-notiz" className="text-xs font-medium">Interne Notiz (optional)</label><p className="text-xs text-muted-foreground">Die Person bekommt keine Nachricht über die Ablehnung – sag ihr selbst Bescheid.</p>
                  <textarea
                    id="ablehnung-notiz"
                    value={rejectNotes}
                    onChange={(e) => setRejectNotes(e.target.value)}
                    rows={3}
                    placeholder="Begründung für die Ablehnung…"
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none"
                  />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => rejectMutation.mutate(selected)}
                      disabled={rejectMutation.isPending}
                    >
                      Ablehnen bestätigen
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setShowReject(false)}>
                      Abbrechen
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {selected?.status === "pending" && !showReject && aufnehmenFragen && (
            <Rueckfrage
              className="border-t pt-3"
              frage={`${selected.first_name} ${selected.last_name} aufnehmen?`} hinweis="Die Person bekommt eine Mail, mit der sie ihr Passwort festlegt und in den Mitgliederbereich kommt."
              bestaetigen="Ja, aufnehmen"
              gefaehrlich={false}
              beschaeftigt={approveMutation.isPending}
              onBestaetigen={() => {
                setAufnehmenFragen(false);
                approveMutation.mutate(selected);
              }}
              onAbbrechen={() => setAufnehmenFragen(false)}
            />
          )}

          {selected?.status === "pending" && !showReject && !aufnehmenFragen && (
            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                variant="outline"
                className="text-destructive border-destructive/30 hover:bg-destructive/10"
                onClick={() => setShowReject(true)}
              >
                <X size={14} className="mr-1" /> Ablehnen
              </Button>
              <Button onClick={() => setAufnehmenFragen(true)} disabled={approveMutation.isPending}>
                <Check size={14} className="mr-1" /> Genehmigen & einladen
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default MemberApplicationsAdmin;
