import { useState } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from "@/components/ui/command";
import { Trash2, UserCheck, UserPlus, Check, X, ChevronDown } from "lucide-react";
import { format, parseISO } from "date-fns";
import { de } from "date-fns/locale";
import { ordneAnmeldungZu, veranstaltungSchluessel } from "@/daten/veranstaltungen";
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { FormField, FormResponse, FormAnswer } from "@/components/event-forms/types";
import { antwortAlsText } from "@/components/event-forms/antwortText";

interface Member { id: string; display_name: string; is_active: boolean | null }

type Anmeldung = FormResponse & { answers: FormAnswer[] };

interface Props {
  fields: FormField[];
  responses: Anmeldung[];
  canDelete?: boolean;
  onDelete?: (responseId: string) => void;
  members?: Member[];
  formId?: string;
  canAssign?: boolean;
}

function getAnswer(response: Anmeldung, fieldId: string) {
  return response.answers?.find((a) => a.field_id === fieldId)?.value;
}

/**
 * Alle Anmeldungen: am Handy als aufklappbare Karten, ab sm als Tabelle mit
 * einer Spalte je Frage. Dazu Zuordnen zu einem Mitglied und Löschen.
 */
export default function EvalResponsesTable({
  fields, responses, canDelete, onDelete, members = [], formId, canAssign,
}: Props) {
  const dataFields = fields.filter((f) => f.type !== "section");
  const [pendingDelete, setPendingDelete] = useState<Anmeldung | null>(null);
  const [openAssignId, setOpenAssignId] = useState<string | null>(null);
  const { toast } = useToast();
  const qc = useQueryClient();

  const assign = useMutation({
    mutationFn: ({ responseId, userId }: { responseId: string; userId: string | null }) =>
      ordneAnmeldungZu(responseId, userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: veranstaltungSchluessel.anmeldungen(formId) });
      toast({ variant: "erfolg", title: "Zuordnung gespeichert" });
      setOpenAssignId(null);
    },
    onError: (err) => {
      toast({ title: "Fehler", description: err.message, variant: "destructive" });
    },
  });

  const activeMembers = members.filter((m) => m.is_active !== false);

  // Tabelle und Karten stehen beide im Dokument, eine davon per CSS verborgen.
  // Die Auswahlliste gehört deshalb zur Darstellung, sonst öffneten sich
  // zwei – eine davon an einem unsichtbaren Knopf.
  const zuordnung = (resp: Anmeldung, darstellung: "tabelle" | "karte") => (
    <Zuordnung
      resp={resp}
      members={members}
      activeMembers={activeMembers}
      open={openAssignId === `${darstellung}:${resp.id}`}
      onOpenChange={(o) => setOpenAssignId(o ? `${darstellung}:${resp.id}` : null)}
      onAssign={(userId) => assign.mutate({ responseId: resp.id, userId })}
    />
  );

  return (
    <>
      {/* Ab sm die Tabelle; darunter wäre sie mit einer Spalte je Frage
          viele Bildschirme breit. */}
      <ul className="space-y-2 sm:hidden">
        {responses.length === 0 && (
          <li className="text-center text-sm text-muted-foreground py-8">Noch keine Anmeldungen.</li>
        )}
        {responses.map((resp) => (
          <AnmeldungsKarte
            key={resp.id}
            resp={resp}
            dataFields={dataFields}
            zuordnung={canAssign ? zuordnung(resp, "karte") : null}
            onDelete={canDelete ? () => setPendingDelete(resp) : undefined}
          />
        ))}
      </ul>

      <div className="hidden sm:block border rounded-lg overflow-hidden">
        <Table scrollLabel="Anmeldungen, waagerecht scrollbar">
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-[140px] sticky left-0 z-20 bg-background border-r">
                  Name
                </TableHead>
                {canAssign && (
                  <TableHead className="min-w-[180px] text-xs whitespace-nowrap">
                    Mitglied
                  </TableHead>
                )}
                {/* Lange Fragen umbrechen statt die Spalte breit zu ziehen:
                    eine Frage als Überschrift wird schnell 400 px lang. */}
                {dataFields.map((f) => (
                  <TableHead key={f.id} className="min-w-[120px] max-w-[180px] text-xs align-bottom">
                    {f.label}
                  </TableHead>
                ))}
                <TableHead className="text-xs whitespace-nowrap">Datum</TableHead>
                {canDelete && <TableHead className="w-10" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {responses.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={dataFields.length + 2 + (canDelete ? 1 : 0) + (canAssign ? 1 : 0)}
                    className="text-center text-muted-foreground py-8"
                  >
                    Noch keine Anmeldungen.
                  </TableCell>
                </TableRow>
              ) : (
                responses.map((resp) => (
                  <TableRow key={resp.id}>
                    <TableCell className="font-medium sticky left-0 z-10 bg-background border-r align-top max-w-[180px]">
                      {resp.respondent_name}
                    </TableCell>
                    {canAssign && (
                      <TableCell className="text-xs">{zuordnung(resp, "tabelle")}</TableCell>
                    )}
                    {dataFields.map((f) => {
                      const text = antwortAlsText(f, getAnswer(resp, f.id));
                      return (
                        <TableCell key={f.id} className="text-sm align-top max-w-[260px]">
                          <span className="block truncate" title={text || undefined}>{text}</span>
                        </TableCell>
                      );
                    })}
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {format(parseISO(resp.created_at), "dd.MM.yy", { locale: de })}
                    </TableCell>
                    {canDelete && (
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive hover:text-destructive"
                          onClick={() => setPendingDelete(resp)}
                          aria-label={`Anmeldung von ${resp.respondent_name} löschen`}
                        >
                          <Trash2 size={14} />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
        </Table>
      </div>

      <AlertDialog open={!!pendingDelete} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Anmeldung wirklich löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              Die Anmeldung von <strong>{pendingDelete?.respondent_name}</strong> wird unwiderruflich gelöscht.
              Alle damit verbundenen Antworten (Tage, Zelte, Einkäufer-Status etc.) gehen verloren und
              fließen nicht mehr in die Auswertung oder Logistik-Planung ein.
              <br /><br />
              Diese Aktion kann nicht rückgängig gemacht werden. Bitte stelle vorab sicher, dass die
              Anmeldung wirklich entfernt werden soll, etwa weil sie doppelt erfasst wurde (Mitglied und Gast).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (pendingDelete && onDelete) onDelete(pendingDelete.id);
                setPendingDelete(null);
              }}
            >
              Endgültig löschen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

interface ZuordnungProps {
  resp: Anmeldung;
  members: Member[];
  activeMembers: Member[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAssign: (userId: string | null) => void;
}

/** Schaltfläche mit Auswahlliste, die eine Anmeldung einem Mitglied zuordnet. */
function Zuordnung({ resp, members, activeMembers, open, onOpenChange, onAssign }: ZuordnungProps) {
  const matched = resp.user_id ? members.find((m) => m.id === resp.user_id) : null;
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-2 gap-1.5 text-xs w-full justify-start"
        >
          {matched ? (
            <>
              <UserCheck size={12} className="text-primary shrink-0" />
              <span className="truncate">{matched.display_name}</span>
            </>
          ) : resp.user_id ? (
            <Badge variant="secondary" className="text-[10px]">Eingeloggt</Badge>
          ) : (
            <>
              <UserPlus size={12} className="text-muted-foreground shrink-0" />
              <span className="text-muted-foreground">Gast, noch nicht zugeordnet</span>
            </>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="p-0 w-[260px]" align="start">
        <Command>
          <CommandInput placeholder="Mitglied suchen…" />
          <CommandList>
            <CommandEmpty>Kein Treffer.</CommandEmpty>
            {resp.user_id && (
              <CommandGroup>
                <CommandItem
                  onSelect={() => onAssign(null)}
                  className="text-destructive"
                >
                  <X size={14} className="mr-2" />
                  Zuordnung entfernen
                </CommandItem>
              </CommandGroup>
            )}
            <CommandGroup heading="Mitglieder">
              {activeMembers.map((m) => (
                <CommandItem
                  key={m.id}
                  value={m.display_name}
                  onSelect={() => onAssign(m.id)}
                >
                  {resp.user_id === m.id && <Check size={14} className="mr-2 text-primary" />}
                  <span className={resp.user_id === m.id ? "" : "ml-6"}>{m.display_name}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

interface AnmeldungsKarteProps {
  resp: Anmeldung;
  dataFields: FormField[];
  /** Zuordnung zu einem Mitglied, falls erlaubt. */
  zuordnung: React.ReactNode;
  onDelete?: () => void;
}

/** Eine Anmeldung als Karte: eingeklappt Name und Datum, aufgeklappt alle Antworten. */
function AnmeldungsKarte({ resp, dataFields, zuordnung, onDelete }: AnmeldungsKarteProps) {
  const [offen, setOffen] = useState(false);
  const rumpfId = `anmeldung-${resp.id}`;
  return (
    <li className={`border rounded-lg transition-colors ${offen ? "bg-card" : "hover:bg-accent/50"}`}>
      <button
        type="button"
        aria-expanded={offen}
        aria-controls={rumpfId}
        onClick={() => setOffen(!offen)}
        className="w-full flex items-center justify-between gap-2 p-3 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className={`font-medium text-sm min-w-0 break-words ${offen ? "" : "line-clamp-1"}`}>
          {resp.respondent_name}
        </span>
        <span className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-muted-foreground">
            {format(parseISO(resp.created_at), "dd.MM.yy", { locale: de })}
          </span>
          <ChevronDown
            size={16}
            aria-hidden
            className={`text-muted-foreground transition-transform ${offen ? "rotate-180" : ""}`}
          />
        </span>
      </button>

      {offen && (
        <div id={rumpfId} className="px-3 pb-3 space-y-3">
          <dl className="space-y-2 text-sm">
            {dataFields.map((f) => {
              const text = antwortAlsText(f, getAnswer(resp, f.id));
              return (
                <div key={f.id}>
                  <dt className="text-xs text-muted-foreground">{f.label}</dt>
                  <dd className="break-words">{text || <span className="text-muted-foreground">–</span>}</dd>
                </div>
              );
            })}
          </dl>
          {(zuordnung || onDelete) && (
            <div className="flex flex-wrap items-center gap-2 pt-3 border-t">
              {zuordnung && (
                <div className="flex-1 min-w-0 text-xs">
                  <span className="block text-muted-foreground mb-0.5">Mitglied</span>
                  {zuordnung}
                </div>
              )}
              {onDelete && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={onDelete}
                  aria-label={`Anmeldung von ${resp.respondent_name} löschen`}
                >
                  <Trash2 size={14} className="mr-1" aria-hidden /> Löschen
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}
