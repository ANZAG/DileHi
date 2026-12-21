import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, Plus, Trash2, Archive, Eye, MessageSquare, PenLine, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { useRollenkatalog } from "@/daten/mitglieder";
import { Hilfe } from "@/components/Hilfe";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { InfoKnopf } from "@/components/ui/infoKnopf";
import {
  loescheRubrik, ladeRubriken, ladeRubrikRechte, speichereRubrik, setzeRubrikRecht,
  type CategoryStatus, type ForumCategory,
  forumSchluessel,
} from "@/daten/forum";
import { SortierbareListe } from "@/components/ui/sortierbar";
import { speichereReihenfolge, type Platz } from "@/daten/reihenfolge";

const STATUS_LABEL: Record<CategoryStatus, string> = {
  vorgeschlagen: "Vorgeschlagen",
  aktiv: "Aktiv",
  archiviert: "Archiviert",
};

const RIGHTS = [
  { key: "can_view" as const, label: "Sehen", icon: Eye, hint: "Die Rubrik erscheint überhaupt." },
  { key: "can_reply" as const, label: "Antworten", icon: MessageSquare, hint: "Auf Themen antworten." },
  { key: "can_start" as const, label: "Eröffnen", icon: PenLine, hint: "Neue Themen anlegen." },
  { key: "is_moderator" as const, label: "Moderieren", icon: Shield, hint: "Anheften, schließen und entfernen. Gilt nur für diese Rubrik." },
];

/**
 * Rubriken und ihre Rechte.
 *
 * Drei getrennte Rechte statt einer Moderationsflagge, weil die üblichen Fälle
 * sonst nicht abbildbar sind: „Vorstandsintern“ für andere unsichtbar,
 * „Ankündigungen“ für alle lesbar aber nur vom Vorstand befüllbar, „Plauderei“
 * offen für alle.
 */
export default function ForumCategoriesAdmin() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [loeschen, setLoeschen] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ name: string; description: string } | null>(null);

  const { data: categories = [], isLoading } = useQuery({
    queryKey: forumSchluessel.rubriken(), queryFn: ladeRubriken,
  });
  const { data: rights = [] } = useQuery({
    queryKey: forumSchluessel.rubrikRechte(), queryFn: ladeRubrikRechte,
  });
  const { data: roles = [] } = useRollenkatalog();

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: forumSchluessel.rubriken() });
    queryClient.invalidateQueries({ queryKey: forumSchluessel.rubrikRechte() });
  };

  const sortieren = useMutation({
    mutationFn: (plaetze: Platz[]) => speichereReihenfolge("forum_categories", plaetze),
    onSettled: invalidate,
    onError: (err: Error) => toast({ title: "Reihenfolge nicht gespeichert", description: err.message, variant: "destructive" }),
  });

  const save = useMutation({
    mutationFn: (c: Partial<ForumCategory> & { id?: string }) => speichereRubrik(c),
    onSuccess: () => { invalidate(); setDraft(null); },
    onError: (e: Error) => toast({ title: "Nicht gespeichert", description: e.message, variant: "destructive" }),
  });

  const remove = useMutation({
    mutationFn: (id: string) => loescheRubrik(id),
    onSuccess: () => { invalidate(); toast({ variant: "erfolg", title: "Rubrik gelöscht" }); },
    onError: (e: Error) => toast({ title: "Nicht gelöscht", description: e.message, variant: "destructive" }),
  });

  const toggleRight = useMutation({
    mutationFn: ({ categoryId, role, patch }: {
      categoryId: string; role: string; patch: Record<string, boolean>;
    }) => setzeRubrikRecht(categoryId, role, patch),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: forumSchluessel.rubrikRechte() }),
    onError: (e: Error) => toast({ title: "Recht nicht geändert", description: e.message, variant: "destructive" }),
  });

  const rightFor = (categoryId: string, role: string) =>
    rights.find((r) => r.category_id === categoryId && r.role === role);

  if (isLoading) {
    return <div className="flex justify-center py-12"><Loader2 className="animate-spin h-6 w-6 text-muted-foreground" /></div>;
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-serif text-lg font-semibold">Forum-Rubriken</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Von Mitgliedern vorgeschlagene Rubriken erscheinen erst im Forum, wenn du sie hier freigibst. Je Rubrik legst du fest, welche Rolle sie sehen, darin antworten oder Themen eröffnen darf.
        </p>
      </div>

      <SortierbareListe
        eintraege={categories}
        schluessel={(c) => c.id}
        onReihenfolge={(plaetze) => sortieren.mutate(plaetze)}
        className="space-y-5"
        zeileClassName="rounded-lg border"
      >
        {(c, griff) => (
        <>
          <div className="flex flex-wrap items-center gap-2 p-3">
            {griff}
            <div className="min-w-0 flex-1">
              <p className="font-medium text-sm">
                {c.name}
                {c.is_event_room && (
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    · Rubrik für Gespräche zu Veranstaltungen
                  </span>
                )}
              </p>
              {c.description && <p className="text-xs text-muted-foreground">{c.description}</p>}
            </div>

            <Select
              value={c.status}
              onValueChange={(v) => save.mutate({ ...c, status: v as CategoryStatus })}
            >
              <SelectTrigger className="h-8 w-full sm:w-40 text-xs" aria-label={`Status von „${c.name}“`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(STATUS_LABEL) as CategoryStatus[]).map((s) => (
                  <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Die Hilfe ist ein eigener Knopf; im Knopf stünde ein Knopf. */}
            <span className="inline-flex items-center">
              <Button
                variant="outline" size="sm"
                aria-expanded={expanded === c.id}
                aria-label={`Rechte für „${c.name}“`}
                onClick={() => setExpanded(expanded === c.id ? null : c.id)}
              >
                Rechte
              </Button>
              <Hilfe k="forum_rechte" />
            </span>

            {/* Der Platz für die Tonne bleibt auch ohne Tonne (Veranstaltungs-
                Rubrik) stehen, damit die Spalten untereinander fluchten. */}
            <div className="w-10 shrink-0 flex justify-center">
              {!c.is_event_room && (
                <Button
                  variant="ghost" size="icon"
                  aria-label={`Rubrik „${c.name}“ löschen`}
                  aria-expanded={loeschen === c.id}
                  onClick={() => setLoeschen(loeschen === c.id ? null : c.id)}
                >
                  <Trash2 size={15} className="text-destructive" />
                </Button>
              )}
            </div>
          </div>

          {loeschen === c.id && (
            <Rueckfrage
              className="border-t p-3"
              frage={`Rubrik „${c.name}“ mit allen Themen und Beiträgen löschen?`} hinweis="Das lässt sich nicht rückgängig machen. Soll nur nichts Neues mehr dazukommen, archiviere die Rubrik lieber."
              onBestaetigen={() => { remove.mutate(c.id); setLoeschen(null); }}
              onAbbrechen={() => setLoeschen(null)}
            />
          )}

          {expanded === c.id && (
            <div className="border-t p-3 overflow-x-auto">
              <table className="w-full text-sm min-w-[520px]">
                <thead>
                  <tr className="text-xs text-muted-foreground">
                    <th scope="col" className="text-left font-medium py-1.5 pr-3">Rolle</th>
                    {RIGHTS.map((r) => (
                      <th key={r.key} scope="col" className="font-medium py-1.5 px-2">
                        <span className="inline-flex items-center gap-1">
                          <r.icon size={12} /> {r.label}
                          <InfoKnopf thema={r.label}>{r.hint}</InfoKnopf>
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {roles.map((role) => {
                    const current = rightFor(c.id, role.key);
                    return (
                      <tr key={role.key} className="border-t">
                        <th scope="row" className="py-1.5 pr-3 text-left font-normal">{role.label}</th>
                        {RIGHTS.map((r) => (
                          <td key={r.key} className="py-1.5 px-2 text-center">
                            <Checkbox
                              checked={!!current?.[r.key]}
                              aria-label={`${role.label}: ${r.label}`}
                              onCheckedChange={(v) =>
                                toggleRight.mutate({
                                  categoryId: c.id,
                                  role: role.key,
                                  patch: {
                                    can_view: !!current?.can_view,
                                    can_reply: !!current?.can_reply,
                                    can_start: !!current?.can_start,
                                    is_moderator: !!current?.is_moderator,
                                    [r.key]: v === true,
                                  },
                                })
                              }
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="text-xs text-muted-foreground mt-2">
                „Moderieren“ gilt nur für diese Rubrik. Wer im ganzen Forum moderieren soll, bekommt unter „Berechtigungen“ das Recht „Forum moderieren“.
              </p>
            </div>
          )}
        </>
        )}
      </SortierbareListe>

      {draft ? (
        <div className="rounded-lg border p-3 space-y-2">
          <div>
            <Label htmlFor="new-cat" className="text-sm">Name</Label>
            <Input id="new-cat" value={draft.name} autoFocus
              onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="new-cat-desc" className="text-sm">Kurzbeschreibung</Label>
            <Input id="new-cat-desc" value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDraft(null)}>Abbrechen</Button>
            <Button
              disabled={!draft.name.trim()}
              onClick={() => save.mutate({
                name: draft.name.trim(),
                description: draft.description.trim() || null,
                status: "aktiv",
                sort_order: (categories.at(-1)?.sort_order ?? 0) + 10,
                created_by: user?.id,
              })}
            >
              <Check size={15} className="mr-1" /> Anlegen
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="outline" size="sm" onClick={() => setDraft({ name: "", description: "" })}>
          <Plus size={15} className="mr-1" /> Rubrik anlegen
        </Button>
      )}

      {categories.some((c) => c.status === "archiviert") && (
        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
          <Archive size={12} /> Archivierte Rubriken bleiben lesbar, aber niemand kann dort schreiben.
        </p>
      )}
    </div>
  );
}
