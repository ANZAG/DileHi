import { useState, useEffect, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Json } from "@/integrations/supabase/types";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { ArrowLeft, Plus, Trash2, Copy, FileText, Save, RotateCcw } from "lucide-react";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import type { FormField } from "@/lib/formularfelder";
import FieldListEditor from "@/components/event-forms/FieldListEditor";
import FormPreview from "@/components/event-forms/FormPreview";
import { fetchDefaultTemplate } from "@/components/event-forms/templateStore";
import { readFormSettings, useFormSettings } from "@/components/event-forms/formSettings";
import { SEITE } from "@/lib/layout";
import {
  aendereFormular,
  legeFormularAn,
  loescheFormular,
  useFormular,
  useFormularFelder,
  useVeranstaltung,
  veranstaltungSchluessel,
} from "@/daten/veranstaltungen";
import { NeuHier, SeitenTitel } from "@/components/onboarding/NeuHier";
import { Sicherheitsfrage } from "@/components/ui/sicherheitsfrage";
import { neueFeldkennung, speichereFelder } from "@/daten/felder";

// Stabile Referenz – siehe Kommentar am Entwurfs-Effekt.
const EMPTY_FIELDS: FormField[] = [];

export default function EventFormBuilder({ embedded = false }: { embedded?: boolean } = {}) {
  const { eventId } = useParams<{ eventId: string }>();
  const navigate = useNavigate();
  const { user, hasPermission } = useAuth();
  const isVorstand = hasPermission("events.moderate");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const handleBack = () => navigate("/intern/veranstaltungen");

  const [draft, setDraft] = useState<FormField[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  const { data: event } = useVeranstaltung(eventId);
  const { data: form, isLoading: formLoading } = useFormular(eventId);
  const { data: fields = EMPTY_FIELDS } = useFormularFelder(form?.id);

  // Serverzustand in den Entwurf übernehmen, solange nichts Ungespeichertes offen ist.
  // Die Abhängigkeit muss stabil sein (EMPTY_FIELDS): Ein neues leeres Array je
  // Render ließe den Effekt endlos laufen, solange es kein Formular gibt.
  useEffect(() => {
    if (dirty || !form?.id) return;
    setDraft(fields.map((f) => ({ ...f, options: f.options || [], settings: f.settings || {} })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fields, form?.id]);

  const createForm = useMutation({
    mutationFn: () =>
      legeFormularAn({ eventId: eventId!, titel: event?.title || "Anmeldeformular", userId: user!.id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: veranstaltungSchluessel.formular(eventId) }),
    meta: { fehler: "Formular konnte nicht angelegt werden" },
  });

  // Nur die Aenderung senden; zusammengefuehrt wird in der Datenbank.
  const saveSettings = useFormSettings(form?.id, eventId);

  const loadTemplate = async () => {
    const template = await fetchDefaultTemplate();
    setDraft(
      template.fields.map((f, i) => ({
        ...f,
        id: neueFeldkennung(),
        sort_order: i,
      }))
    );
    setActiveId(null);
    setDirty(true);
    toast({ variant: "erfolg", title: "Vorlage geladen", description: "Prüfe die Fragen und speichere anschließend." });
  };

  const saveFields = useMutation({
    mutationFn: async () => {
      if (!form) return;
      await speichereFelder("event_form_fields", fields.map((f) => f.id), draft, { zusatz: { form_id: form.id } });
    },
    onSuccess: () => {
      setDirty(false);
      queryClient.invalidateQueries({ queryKey: veranstaltungSchluessel.felder() });
      toast({ variant: "erfolg", title: "Formular gespeichert" });
    },
  });

  const deleteForm = useMutation({
    mutationFn: async () => {
      if (!form) return;
      await loescheFormular(form.id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: veranstaltungSchluessel.formular(eventId) });
      setDirty(false);
      toast({ variant: "erfolg", title: "Formular gelöscht" });
    },
  });

  const updateForm = useMutation({
    mutationFn: async (updates: { title?: string; description?: string | null; is_open?: boolean; settings?: Json }) => {
      if (!form) return;
      await aendereFormular(form.id, updates);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: veranstaltungSchluessel.formular(eventId) }),
    meta: { fehler: "Nicht gespeichert" },
  });

  // Nach dem Anmeldeschluss das Formular schließen.
  useEffect(() => {
    if (!form?.is_open) return;
    const closesAt = readFormSettings(form).closes_at;
    if (closesAt && new Date(closesAt).getTime() < Date.now()) {
      updateForm.mutate({ is_open: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form?.id, form?.is_open, readFormSettings(form).closes_at]);


  const discard = () => {
    setDraft(fields.map((f) => ({ ...f, options: f.options || [], settings: f.settings || {} })));
    setDirty(false);
    setActiveId(null);
  };

  const eventDates = useMemo(
    () => ({
      start: event?.start_date || undefined,
      end: event?.end_date || null,
    }),
    [event]
  );

  if (!eventId) return null;

  const inhalt = (
    <>

        {!formLoading && !form && (
          <div className="text-center py-12 border-2 border-dashed rounded-lg">
            <FileText size={48} className="mx-auto text-muted-foreground mb-4" />
            <h2 className="font-semibold text-lg mb-2">Noch kein Formular vorhanden</h2>
            <p className="text-sm text-muted-foreground mb-4">Erstelle ein Anmeldeformular für diese Veranstaltung.</p>
            <Button onClick={() => createForm.mutate()} disabled={createForm.isPending}>
              <Plus size={16} className="mr-1" /> Formular anlegen
            </Button>
          </div>
        )}

        {form && (
          <div className="space-y-4">
            <div className="border rounded-lg p-4 space-y-3">
              <div>
                <Label htmlFor="form-title" className="text-sm">
                  Titel des Formulars <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="form-title"
                  defaultValue={form.title}
                  required
                  aria-invalid={!form.title?.trim()}
                  onBlur={(e) => {
                    const v = e.target.value.trim();
                    if (!v) {
                      e.target.value = form.title;
                      toast({ title: "Titel darf nicht leer sein", variant: "destructive" });
                      return;
                    }
                    if (v !== form.title) updateForm.mutate({ title: v });
                  }}
                />
                {!form.title?.trim() && (
                  <p className="text-xs text-destructive mt-1">Bitte einen Titel vergeben.</p>
                )}
              </div>
              <div>
                <Label htmlFor="form-desc" className="text-sm">Beschreibung (optional)</Label>
                <Textarea
                  id="form-desc"
                  rows={2}
                  defaultValue={form.description || ""}
                  placeholder="Kurzer Hinweis, der über dem Formular steht"
                  onBlur={(e) => updateForm.mutate({ description: e.target.value.trim() || null })}
                />
              </div>
            </div>

            <div className="border rounded-lg p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h2 className="font-semibold text-sm">Anmeldezeitraum</h2>
                <div className="flex items-center gap-2">
                  <Label htmlFor="form-open" className="text-sm">Anmeldung möglich</Label>
                  <Switch
                    id="form-open"
                    checked={form.is_open}
                    onCheckedChange={(checked) => updateForm.mutate({ is_open: checked })}
                  />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="form-opens" className="text-xs text-muted-foreground">Öffnet am</Label>
                  <Input
                    id="form-opens"
                    type="datetime-local"
                    defaultValue={readFormSettings(form).opens_at || ""}
                    onBlur={(e) => saveSettings.mutate({ opens_at: e.target.value || null })}
                  />
                </div>
                <div>
                  <Label htmlFor="form-closes" className="text-xs text-muted-foreground">Schließt am</Label>
                  <Input
                    id="form-closes"
                    type="datetime-local"
                    defaultValue={readFormSettings(form).closes_at || ""}
                    onBlur={(e) => saveSettings.mutate({ closes_at: e.target.value || null })}
                  />
                </div>
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                Leer lassen heißt unbegrenzt. Der Zeitraum gilt zusätzlich zum Schalter,
                ist er abgelaufen, schließt sich das Formular von selbst.
              </p>
            </div>

            <div data-tour="knopf-vorlage" className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={loadTemplate}>
                <Copy size={14} className="mr-1" /> Vorlage laden
              </Button>
            </div>

            <div data-tour="speicherleiste" className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2">
              <p className="text-xs text-muted-foreground flex-1 min-w-[12rem]">
                {dirty
                  ? "Du hast ungespeicherte Änderungen."
                  : "Alle Änderungen sind gespeichert."}
              </p>
              {dirty && (
                <Button variant="ghost" size="sm" onClick={discard}>
                  <RotateCcw size={14} className="mr-1" /> Verwerfen
                </Button>
              )}
              <Button size="sm" onClick={() => saveFields.mutate()} disabled={!dirty || saveFields.isPending}>
                <Save size={14} className="mr-1" /> Speichern
              </Button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
              <FieldListEditor
                fields={draft}
                onChange={(next) => {
                  setDraft(next);
                  setDirty(true);
                }}
                activeId={activeId}
                onActiveChange={setActiveId}
              />

              <div className="lg:sticky lg:top-20 self-start w-full">
                <FormPreview
                  title={form.title}
                  description={form.description}
                  fields={draft}
                  eventStartDate={eventDates.start}
                  eventEndDate={eventDates.end}
                  highlightFieldId={activeId}
                />
              </div>
            </div>
          </div>
        )}

        {form && isVorstand && (
          <div className="mt-8 border-t pt-4">
            <Sicherheitsfrage
              ausloeser={
                <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive hover:bg-destructive/10">
                  <Trash2 size={14} className="mr-1" /> Formular löschen
                </Button>
              }
              titel="Formular löschen?"
              onBestaetigen={() => deleteForm.mutate()}
            >
              Alle Felder und alle bereits eingegangenen Anmeldungen werden unwiderruflich gelöscht. Das lässt sich
              nicht rückgängig machen.
            </Sicherheitsfrage>
          </div>
        )}

    </>
  );

  // Eingebettet als Reiter in EventFormPage kommen Rahmen und Kopfzeile von dort.
  return embedded ? inhalt : <Seitenrahmen veranstaltung={event?.title} onZurueck={handleBack}>{inhalt}</Seitenrahmen>;
}

function Seitenrahmen({ veranstaltung, onZurueck, children }: {
  veranstaltung?: string;
  onZurueck: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <div className="flex items-center gap-3 mb-6">
          <Button variant="ghost" size="icon" onClick={onZurueck} aria-label="Zurück"><ArrowLeft size={20} /></Button>
          <div className="flex-1 min-w-0">
            <SeitenTitel tour="anmeldeformular">Anmeldeformular</SeitenTitel>
            {veranstaltung && <p className="text-sm text-muted-foreground truncate">{veranstaltung}</p>}
          </div>
        </div>
        <NeuHier
          tour="anmeldeformular"
          text="Zum ersten Mal ein Formular gebaut? Zwei Minuten, dann weißt du, worauf es ankommt."
        />
        {children}
      </div>
    </div>
  );
}
