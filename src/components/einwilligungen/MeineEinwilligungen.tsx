import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleDashed, HeartPulse, Loader2, Plus, ShieldQuestion, Trash2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { datumDe } from "@/lib/datum";
import {
  einwilligungSchluessel, ladeGeburtsdatum, ladeMeineEinwilligungen, ladeMeineNotfallkontakte, legeNotfallkontaktAn,
  loescheNotfallkontakt, speichereEinwilligung, useEinwilligungsArten,
} from "@/daten/einwilligungen";
import { istMinderjaehrig } from "@/hooks/useEinwilligungen";
import { Feld } from "@/components/ui/feld";
import { SofortGespeichert } from "@/components/SofortGespeichert";
import { useWegklappen, Wegklappen } from "@/components/ui/wegklappen";

/**
 * „Einwilligungen und Notfallkontakt“ im Profil.
 *
 * Jede Einwilligung einzeln, mit ihrem vollen Wortlaut – wer zustimmt, soll
 * wissen, wozu. Ja und Nein sehen gleich aus; Nein ist keine schlechtere
 * Antwort. Bei Minderjährigen trägt ein Erziehungsberechtigter seinen Namen
 * ein. Jede Entscheidung landet mit Zeitpunkt im Protokoll des Vereins.
 */
export default function MeineEinwilligungen() {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: arten = [] } = useEinwilligungsArten();

  const { data: geburtsdatum } = useQuery({
    queryKey: einwilligungSchluessel.geburtsdatum(user?.id),
    queryFn: () => ladeGeburtsdatum(user!.id),
    enabled: !!user,
  });

  const { data: meine = [] } = useQuery({
    queryKey: einwilligungSchluessel.meine(user?.id),
    queryFn: () => ladeMeineEinwilligungen(user!.id),
    enabled: !!user,
  });

  const { data: kontakte = [] } = useQuery({
    queryKey: einwilligungSchluessel.kontakteVon(user?.id),
    queryFn: () => ladeMeineNotfallkontakte(user!.id),
    enabled: !!user,
  });

  const minderjaehrig = istMinderjaehrig(geburtsdatum);
  const [erziehungsberechtigt, setErziehungsberechtigt] = useState("");
  const [neuerKontakt, setNeuerKontakt] = useState<{ name: string; phone: string; relation: string } | null>(null);

  const entscheiden = useMutation({
    mutationFn: ({ typeId, granted }: { typeId: string; granted: boolean }) =>
      speichereEinwilligung({
        user_id: user!.id,
        type_id: typeId,
        granted,
        guardian_name: minderjaehrig ? erziehungsberechtigt.trim() || null : null,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: einwilligungSchluessel.alle }),
    onError: (err: Error) => toast({ title: "Nicht gespeichert", description: err.message, variant: "destructive" }),
  });

  const kontaktSpeichern = useMutation({
    mutationFn: () =>
      legeNotfallkontaktAn({
        user_id: user!.id,
        name: neuerKontakt!.name.trim(),
        phone: neuerKontakt!.phone.trim(),
        relation: neuerKontakt!.relation.trim() || null,
      }),
    onSuccess: () => {
      setNeuerKontakt(null);
      qc.invalidateQueries({ queryKey: einwilligungSchluessel.kontakte() });
    },
    onError: (err: Error) => toast({ title: "Nicht gespeichert", description: err.message, variant: "destructive" }),
  });

  const { wegklappen, istWeg } = useWegklappen();
  const kontaktLoeschen = useMutation({
    mutationFn: loescheNotfallkontakt,
    onSuccess: async (_, id) => {
      await wegklappen(id, () => qc.invalidateQueries({ queryKey: einwilligungSchluessel.kontakte() }));
    },
  });

  const aktiv = arten.filter((a) => a.is_active);

  return (
    <div data-tour="profil-einwilligungen" className="p-6 rounded-lg border bg-card space-y-5">
      <div>
        <h3 className="font-serif text-lg font-semibold flex items-center gap-2">
          <ShieldQuestion size={18} /> Einwilligungen
        </h3>
        <p className="text-sm text-muted-foreground mt-1">
          Freiwillig und jederzeit änderbar. Eine Änderung gilt ab sofort, nicht
          rückwirkend, und steht mit dem Klick schon fest. <SofortGespeichert />
        </p>
      </div>

      {minderjaehrig && (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-3 space-y-2">
          <p className="text-sm text-amber-900">
            Laut Geburtsdatum bist du noch nicht volljährig. Deshalb entscheidet ein Erziehungsberechtigter.
          </p>
          <div>
            <Label className="text-xs text-amber-900" htmlFor="erziehungsberechtigt">Name des Erziehungsberechtigten</Label>
            <Input
              id="erziehungsberechtigt"
              className="h-9 bg-background"
              value={erziehungsberechtigt}
              onChange={(e) => setErziehungsberechtigt(e.target.value)}
            />
          </div>
        </div>
      )}

      <ul className="space-y-3">
        {aktiv.map((art) => {
          const eintrag = meine.find((m) => m.type_id === art.id);
          const gesperrt = entscheiden.isPending || (minderjaehrig && !erziehungsberechtigt.trim());
          return (
            <li key={art.id} className="rounded-md border p-3 space-y-2">
              <p className="text-sm font-medium">{art.label}</p>
              <p className="text-xs text-muted-foreground">{art.text}</p>
              {/* Der Stand steht als Text da, die Änderung ist eine eigene
                  Handlung: Ein gefüllter Knopf läse sich als Aufforderung,
                  nicht als Auskunft. */}
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                <EinwilligungsStand granted={eintrag?.granted} />
                {eintrag && (
                  <span className="text-xs text-muted-foreground">
                    am {datumDe(eintrag.decided_at.slice(0, 10))}{eintrag.guardian_name ? ` durch ${eintrag.guardian_name}` : ""}
                  </span>
                )}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {eintrag?.granted !== true && (
                  <Button size="sm" variant="outline" disabled={gesperrt}
                    onClick={() => entscheiden.mutate({ typeId: art.id, granted: true })}>
                    {eintrag ? "Doch einwilligen" : "Einwilligen"}
                  </Button>
                )}
                {eintrag?.granted !== false && (
                  <Button size="sm" variant="outline" disabled={gesperrt}
                    onClick={() => entscheiden.mutate({ typeId: art.id, granted: false })}>
                    {eintrag ? "Einwilligung widerrufen" : "Nicht einwilligen"}
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <div className="border-t pt-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-medium text-sm flex items-center gap-2">
            <HeartPulse size={16} /> Notfallkontakt
          </h3>
          {!neuerKontakt && (
            <Button size="sm" variant="outline" onClick={() => setNeuerKontakt({ name: "", phone: "", relation: "" })}>
              <Plus size={14} className="mr-1" /> Kontakt
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          Wen die Leitung einer Veranstaltung anrufen soll, wenn dir etwas passiert. Sichtbar nur für dich, die
          Leitung von Veranstaltungen, zu denen du zugesagt hast, und die Verwaltung.
        </p>
        {kontakte.length === 0 && !neuerKontakt && (
          <p className="text-sm text-muted-foreground">Kein Notfallkontakt eingetragen.</p>
        )}
        <ul className="space-y-1">
          {kontakte.map((k) => (
            <Wegklappen key={k.id} als="li" weg={istWeg(k.id)}>
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 break-words">
                  {k.name}{k.relation && ` (${k.relation})`} · <a href={`tel:${k.phone}`} className="text-primary hover:underline">{k.phone}</a>
                </span>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                  onClick={() => kontaktLoeschen.mutate(k.id)}
                  aria-label="Kontakt löschen"
                >
                  <Trash2 size={13} />
                </Button>
              </div>
            </Wegklappen>
          ))}
        </ul>
        {neuerKontakt && (
          <div className="grid gap-2 sm:grid-cols-3 items-end rounded-md border bg-muted/30 p-3">
            <div>
              <Feld label="Name" labelClassName="text-xs">
                <Input className="h-9" value={neuerKontakt.name} onChange={(e) => setNeuerKontakt({ ...neuerKontakt, name: e.target.value })} />
              </Feld>
            </div>
            <div>
              <Feld label="Telefon" labelClassName="text-xs">
                <Input className="h-9" type="tel" value={neuerKontakt.phone} onChange={(e) => setNeuerKontakt({ ...neuerKontakt, phone: e.target.value })} />
              </Feld>
            </div>
            <div>
              <Feld label="Beziehung (optional)" labelClassName="text-xs">
                <Input className="h-9" value={neuerKontakt.relation} onChange={(e) => setNeuerKontakt({ ...neuerKontakt, relation: e.target.value })} placeholder="z. B. Mutter" />
              </Feld>
            </div>
            <div className="flex gap-2 sm:col-span-3">
              <Button
                size="sm"
                onClick={() => kontaktSpeichern.mutate()}
                disabled={!neuerKontakt.name.trim() || !neuerKontakt.phone.trim() || kontaktSpeichern.isPending}
              >
                {kontaktSpeichern.isPending && <Loader2 size={14} className="mr-1 animate-spin" />} Speichern
              </Button>
              <Button size="sm" variant="outline" onClick={() => setNeuerKontakt(null)}>Abbrechen</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function EinwilligungsStand({ granted }: { granted: boolean | undefined }) {
  if (granted === true) {
    return <span className="inline-flex items-center gap-1 font-medium"><CheckCircle2 size={15} className="text-primary" aria-hidden /> Eingewilligt</span>;
  }
  if (granted === false) {
    return <span className="inline-flex items-center gap-1 font-medium"><XCircle size={15} className="text-muted-foreground" aria-hidden /> Nicht eingewilligt</span>;
  }
  return <span className="inline-flex items-center gap-1 text-muted-foreground"><CircleDashed size={15} aria-hidden /> Noch nicht entschieden</span>;
}
