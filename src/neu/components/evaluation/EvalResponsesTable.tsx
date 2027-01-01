import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from "@/components/ui/command";
import { Trash2, UserCheck, UserPlus, Check, X, Plus, Minus } from "lucide-react";
import { ordneAnmeldungZu, veranstaltungSchluessel } from "@/daten/veranstaltungen";
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { alsAntwort, type AnwesenheitsAntwort, type FormField, type FormResponse, type FormAnswer } from "@/lib/formularfelder";
import { findFieldByRole } from "@/components/event-forms/fieldRoles";
import { nenntAllergie } from "@/components/evaluation/aggregateCatering";
import { antwortAlsText } from "@/components/event-forms/antwortText";
import { nachMuster } from "@/lib/datumsmuster";
import { Sicherheitsfrage } from "@/components/ui/sicherheitsfrage";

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
 * Alle Anmeldungen als Liste mit den Tagen als Punkten; aufgeklappt stehen alle
 * Antworten, das Zuordnen zu einem Mitglied und das Löschen. Die Auswahl darüber
 * zeigt nur, wer an einem Tag da ist oder ein Merkmal hat.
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
  });

  const activeMembers = members.filter((m) => m.is_active !== false);

  const zuordnung = (resp: Anmeldung) => (
    <Zuordnung
      resp={resp}
      members={members}
      activeMembers={activeMembers}
      open={openAssignId === resp.id}
      onOpenChange={(o) => setOpenAssignId(o ? resp.id : null)}
      onAssign={(userId) => assign.mutate({ responseId: resp.id, userId })}
    />
  );

  const [auswahl, setAuswahl] = useState("alle");
  const feld = (rolle: string) => findFieldByRole(fields, rolle);
  const tageVon = (resp: Anmeldung) => {
    const f = feld("attendance.days");
    return (f && alsAntwort<AnwesenheitsAntwort>(getAnswer(resp, f.id))?.days) || [];
  };
  const alleTage = [...new Set(responses.flatMap(tageVon))].sort();
  const filter: { id: string; label: string; passt: (r: Anmeldung) => boolean }[] = [
    ...alleTage.map((t) => ({ id: t, label: nachMuster(t, "EEEE"), passt: (r: Anmeldung) => tageVon(r).includes(t) })),
    { id: "mitfahren", label: "Braucht Mitfahrt", passt: (r: Anmeldung) => { const f = feld("transport.own_car"); return !!f && getAnswer(r, f.id) !== true; } },
    { id: "allergie", label: "Allergie", passt: (r: Anmeldung) => { const f = feld("catering.allergies"); return !!f && nenntAllergie(String(getAnswer(r, f.id) ?? "")); } },
    { id: "gast", label: "Gäste", passt: (r: Anmeldung) => !r.user_id },
  ].filter((x) => { const n = responses.filter(x.passt).length; return n > 0 && n < responses.length; });
  const gezeigt = responses.filter(filter.find((x) => x.id === auswahl)?.passt ?? (() => true));

  return (
    <>
      {filter.length > 0 && (
        <div className="filterreihe" role="group" aria-label="Anmeldungen eingrenzen">
          {[{ id: "alle", label: "Alle", passt: () => true }, ...filter].map((x) => (
            <button key={x.id} type="button" aria-pressed={auswahl === x.id} onClick={() => setAuswahl(x.id)}>
              {x.label} <small>{responses.filter(x.passt).length}</small>
            </button>
          ))}
        </div>
      )}
      <ul className="teilnehmende">
        {gezeigt.map((resp) => (
          <AnmeldungsZeile
            key={resp.id}
            resp={resp}
            dataFields={dataFields}
            alleTage={alleTage}
            tage={tageVon(resp)}
            zuordnung={canAssign ? zuordnung(resp) : null}
            onDelete={canDelete ? () => setPendingDelete(resp) : undefined}
          />
        ))}
      </ul>

      <Sicherheitsfrage
        offen={!!pendingDelete}
        onSchliessen={() => setPendingDelete(null)}
        titel="Anmeldung wirklich löschen?"
        onBestaetigen={() => {
          if (pendingDelete && onDelete) onDelete(pendingDelete.id);
          setPendingDelete(null);
        }}
      >
        Die Anmeldung von <strong>{pendingDelete?.respondent_name}</strong> wird mit allen Antworten gelöscht und zählt
        in der Planung nicht mehr mit. Das lässt sich nicht rückgängig machen.
      </Sicherheitsfrage>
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

interface AnmeldungsZeileProps {
  resp: Anmeldung;
  dataFields: FormField[];
  /** Alle Tage, an denen jemand da ist, für die Punkte. */
  alleTage: string[];
  tage: string[];
  /** Zuordnung zu einem Mitglied, falls erlaubt. */
  zuordnung: React.ReactNode;
  onDelete?: () => void;
}

/** Eine Anmeldung als Zeile: eingeklappt Name und Tage, aufgeklappt alle Antworten. */
function AnmeldungsZeile({ resp, dataFields, alleTage, tage, zuordnung, onDelete }: AnmeldungsZeileProps) {
  const [offen, setOffen] = useState(false);
  const rumpfId = `anmeldung-${resp.id}`;
  const wochentag = (t: string) => nachMuster(t, "EEEEEE");
  const antworten = dataFields
    .map((f) => ({ f, text: antwortAlsText(f, getAnswer(resp, f.id)) }))
    .filter((a) => a.text && a.text !== "–" && a.text !== "Nein");
  return (
    <li className={offen ? "offen" : undefined}>
      <button type="button" aria-expanded={offen} aria-controls={rumpfId} onClick={() => setOffen(!offen)}>
        <b>{resp.respondent_name}{!resp.user_id && <small>Gast</small>}</b>
        <span className="tagpunkte" aria-label={tage.length ? `Dabei: ${tage.map(wochentag).join(", ")}` : undefined}>
          {alleTage.map((t) => <i key={t} className={tage.includes(t) ? "da" : undefined}>{wochentag(t)}</i>)}
        </span>
        {offen ? <Minus size={20} aria-hidden /> : <Plus size={20} aria-hidden />}
      </button>
      {offen && (
        <div id={rumpfId} className="antworten">
          <dl>
            {antworten.map(({ f, text }) => <div key={f.id}><dt>{f.label}</dt><dd>{text}</dd></div>)}
            <div><dt>Angemeldet am</dt><dd>{nachMuster(resp.created_at, "d. MMMM yyyy")}</dd></div>
            {resp.respondent_email && <div><dt>E-Mail</dt><dd><a href={`mailto:${resp.respondent_email}`}>{resp.respondent_email}</a></dd></div>}
          </dl>
          {(zuordnung || onDelete) && (
            <footer>
              {zuordnung}
              {onDelete && (
                <button type="button" className="loeschen" onClick={onDelete} aria-label={`Anmeldung von ${resp.respondent_name} löschen`}>
                  <Trash2 size={18} aria-hidden /> Löschen
                </button>
              )}
            </footer>
          )}
        </div>
      )}
    </li>
  );
}
