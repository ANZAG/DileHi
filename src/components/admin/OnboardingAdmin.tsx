import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Loader2, RotateCcw, Save } from "lucide-react";
import {
  einfuehrungSchluessel, ladeHilfeMitVorgabe, ladeSchritteMitVorgabe, speichereEinfuehrung,
  type HilfetextMitVorgabe, type SchrittMitVorgabe,
} from "@/daten/einfuehrung";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { zeichen } from "@/components/onboarding/icons";
import { Feld } from "@/components/ui/feld";

type Schritt = SchrittMitVorgabe;
type Hilfetext = HilfetextMitVorgabe;


/**
 * Die Touren mit Namen.
 *
 * Ein Schluessel, den diese Liste nicht kennt, wird unter seinem eigenen
 * Namen angezeigt, damit eine neue Tour nicht stillschweigend fehlt.
 */
const TOUR_TITEL: Record<string, string> = {
  start: "Der Rundgang über die Startseite",
  profil: "Aufgaben im Profil",
  veranstaltungen: "Veranstaltungen",
  anmeldeformular: "Das Anmeldeformular zu einer Veranstaltung",
  auswertung: "Die Auswertung der Anmeldungen",
  abstimmungen: "Abstimmungen",
  verwaltung: "Verwaltung",
  seiten: "Seiteneditor",
};

/**
 * Passt die Texte der Einführung an, mit einem Weg zurück auf den
 * Auslieferungszustand.
 *
 * Recht, Modul, Anker und Aufgabe sind nicht anpassbar: Das sind
 * Verkabelungen zum Programm – ein umbenannter Anker zeigt auf nichts mehr.
 */
export default function OnboardingAdmin() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [entwurf, setEntwurf] = useState<Record<string, Partial<Schritt>>>({});
  const [hilfeEntwurf, setHilfeEntwurf] = useState<Record<string, Partial<Hilfetext>>>({});

  const { data: schritte = [], isLoading } = useQuery({
    queryKey: einfuehrungSchluessel.schritteMitVorgabe(),
    queryFn: ladeSchritteMitVorgabe,
  });

  const { data: hilfen = [] } = useQuery({
    queryKey: einfuehrungSchluessel.hilfeMitVorgabe(),
    queryFn: ladeHilfeMitVorgabe,
  });

  const erneuern = () => {
    // Beide Sichten: was die Verwaltung bearbeitet und was Mitglieder sehen.
    qc.invalidateQueries({ queryKey: einfuehrungSchluessel.schritte() });
    qc.invalidateQueries({ queryKey: einfuehrungSchluessel.hilfe() });
  };

  const speichern = useMutation({
    mutationFn: () => speichereEinfuehrung(entwurf, hilfeEntwurf),
    onSuccess: () => {
      setEntwurf({});
      setHilfeEntwurf({});
      erneuern();
      toast({ variant: "erfolg", title: "Gespeichert" });
    },
    onError: (err: Error) =>
      toast({ title: "Nicht gespeichert", description: err.message, variant: "destructive" }),
  });

  const geaendert =
    Object.keys(entwurf).length > 0 || Object.keys(hilfeEntwurf).length > 0;

  const wert = (s: Schritt, feld: "title" | "text" | "tip") =>
    (entwurf[s.key]?.[feld] as string | null | undefined) ?? s[feld] ?? "";

  const setze = (key: string, feld: string, v: unknown) =>
    setEntwurf((e) => ({ ...e, [key]: { ...e[key], [feld]: v } }));

  const zuruecksetzen = (s: Schritt) => {
    if (!s.defaults) return;
    setEntwurf((e) => ({
      ...e,
      [s.key]: {
        ...e[s.key],
        title: s.defaults!.title ?? s.title,
        text: s.defaults!.text ?? s.text,
        tip: s.defaults!.tip ?? null,
      },
    }));
  };

  if (isLoading) {
    return (
      <div className="py-12 flex justify-center">
        <Loader2 className="animate-spin text-muted-foreground" size={20} />
      </div>
    );
  }

  const touren = [...new Set(schritte.map((s) => s.tour))].map((t) => ({
    tour: t,
    schritte: schritte.filter((s) => s.tour === t),
  }));

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="font-serif text-lg font-semibold">Erste Schritte</h2>
          <p className="text-sm text-muted-foreground max-w-prose">
            Die kurze Einführung, die neue Mitglieder nach der ersten Anmeldung sehen. Du änderst hier die Texte; Schritte mit „Aufgabe“ haken sich von selbst ab, sobald das Mitglied sie erledigt hat.
          </p>
        </div>
        <Button size="sm" disabled={!geaendert || speichern.isPending} onClick={() => speichern.mutate()}>
          {speichern.isPending
            ? <Loader2 size={15} className="mr-1 animate-spin" />
            : <Save size={15} className="mr-1" />}
          Speichern
        </Button>
      </div>

      {/* Zugeklappt, damit nicht alle Schritte als Wand aus Eingabefeldern
          dastehen; die Zeile verrät schon, ob ein Schritt ausgeblendet oder
          geändert ist. */}
      <div className="space-y-3">
        {touren.map(({ tour, schritte: liste }) => (
          <details key={tour} className="group/tour rounded-lg border">
            <summary className="flex items-center gap-3 cursor-pointer select-none list-none px-4 py-3 [&::-webkit-details-marker]:hidden">
              <ChevronDown size={16} className="text-muted-foreground shrink-0 transition-transform -rotate-90 group-open/tour:rotate-0" />
              <span className="font-serif text-base font-semibold flex-1 min-w-0">{TOUR_TITEL[tour] ?? tour}</span>
              <span className="text-xs text-muted-foreground shrink-0">
                {liste.length} {liste.length === 1 ? "Schritt" : "Schritte"}
              </span>
            </summary>

            <div className="space-y-2 px-4 pb-4">
              {liste.map((s) => {
                const Icon = zeichen(s.icon);
                const aktiv = (entwurf[s.key]?.is_active as boolean | undefined) ?? s.is_active;
                return (
                  <details key={s.key} className="group/schritt rounded-lg border bg-card">
                    <summary className="flex items-center gap-2 cursor-pointer select-none list-none p-3 [&::-webkit-details-marker]:hidden">
                      <ChevronDown size={14} className="text-muted-foreground shrink-0 transition-transform -rotate-90 group-open/schritt:rotate-0" />
                      <Icon size={16} className="text-primary shrink-0" />
                      <span className={`text-sm font-medium flex-1 min-w-0 truncate ${aktiv ? "" : "text-muted-foreground"}`}>
                        {wert(s, "title") || s.key}
                      </span>
                      {entwurf[s.key] && <span className="text-xs text-primary shrink-0">geändert</span>}
                      {s.task && (
                        <span className="text-xs px-1.5 py-0.5 rounded bg-primary/10 text-primary shrink-0">Aufgabe</span>
                      )}
                      {!aktiv && (
                        <span className="text-xs px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">ausgeblendet</span>
                      )}
                    </summary>

                    <div className="space-y-3 px-3 pb-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs text-muted-foreground font-mono truncate">{s.key}</span>
                        <div className="flex items-center gap-3 shrink-0">
                          {s.defaults && (
                            <button
                              type="button"
                              onClick={() => zuruecksetzen(s)}
                              className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
                            >
                              <RotateCcw size={12} /> Auslieferungszustand
                            </button>
                          )}
                          <label className="flex items-center gap-2 text-xs text-muted-foreground">
                            Zeigen
                            <Switch
                              checked={aktiv}
                              onCheckedChange={(v) => setze(s.key, "is_active", v)}
                              aria-label={`${s.title} zeigen`}
                            />
                          </label>
                        </div>
                      </div>

                      <div>
                        <Feld label="Überschrift" labelClassName="text-xs">
                          <Input
                            className="h-9"
                            value={wert(s, "title")}
                            onChange={(e) => setze(s.key, "title", e.target.value)}
                          />
                        </Feld>
                      </div>
                      <div>
                        <Feld label="Text" labelClassName="text-xs">
                          <Textarea
                            rows={3}
                            value={wert(s, "text")}
                            onChange={(e) => setze(s.key, "text", e.target.value)}
                          />
                        </Feld>
                      </div>
                      <div>
                        <Feld label={<>Tipp <span className="text-muted-foreground font-normal">(optional)</span></>} labelClassName="text-xs">
                          <Input
                            className="h-9"
                            value={wert(s, "tip")}
                            onChange={(e) => setze(s.key, "tip", e.target.value || null)}
                          />
                        </Feld>
                      </div>
                    </div>
                  </details>
                );
              })}
            </div>
          </details>
        ))}

        <details className="group/tour rounded-lg border">
          <summary className="flex items-center gap-3 cursor-pointer select-none list-none px-4 py-3 [&::-webkit-details-marker]:hidden">
            <ChevronDown size={16} className="text-muted-foreground shrink-0 transition-transform -rotate-90 group-open/tour:rotate-0" />
            <span className="font-serif text-base font-semibold flex-1 min-w-0">Hilfe am Feld</span>
            <span className="text-xs text-muted-foreground shrink-0">
              {hilfen.length} {hilfen.length === 1 ? "Text" : "Texte"}
            </span>
          </summary>

          <div className="px-4 pb-4">
            <p className="text-sm text-muted-foreground max-w-prose mb-3">
              Der Text hinter dem kleinen Fragezeichen neben einem Feld. Leerst du ihn, verschwindet das Fragezeichen.
            </p>
            <div className="space-y-4">
              {hilfen.map((h) => (
                <div key={h.key} className="p-4 rounded-lg border bg-card space-y-3">
                  <span className="text-xs text-muted-foreground font-mono">{h.key}</span>
                  <div>
                    <Feld label="Überschrift" labelClassName="text-xs">
                      <Input
                        className="h-9"
                        value={(hilfeEntwurf[h.key]?.title as string | undefined) ?? h.title ?? ""}
                        onChange={(e) =>
                          setHilfeEntwurf((x) => ({ ...x, [h.key]: { ...x[h.key], title: e.target.value } }))
                        }
                      />
                    </Feld>
                  </div>
                  <div>
                    <Feld label="Text" labelClassName="text-xs">
                      <Textarea
                        rows={2}
                        value={(hilfeEntwurf[h.key]?.text as string | undefined) ?? h.text}
                        onChange={(e) =>
                          setHilfeEntwurf((x) => ({ ...x, [h.key]: { ...x[h.key], text: e.target.value } }))
                        }
                      />
                    </Feld>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </details>
      </div>
    </div>
  );
}
