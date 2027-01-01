import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, RotateCcw, Trash2 } from "lucide-react";
import {
  beitragsstufenSchluessel, bieteBeitragsstufeWiederAn, entferneBeitragsstufe, legeBeitragsstufeAn,
} from "@/daten/beitragsstufen";
import { mitgliedSchluessel } from "@/daten/mitglieder";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useBeitragsstufenStatus } from "@/hooks/useBeitragsstufen";
import { meldung, nachfrageText } from "@/components/beitraege/meldungen";
import { SortierbareListe } from "@/components/ui/sortierbar";
import { naechsterPlatz } from "@/daten/reihenfolge";
import { kurzname } from "@/lib/kurzname";
import { euro } from "@/lib/geld";
import type { BeitragsstufeStatus } from "@/lib/beitragsstufen";
import { useReihenfolge } from "@/hooks/useReihenfolge";
import { Sicherheitsfrage } from "@/components/ui/sicherheitsfrage";
import { NeueZeile } from "@/components/admin/NeueZeile";

/** Der Jahresbeitrag einer Stufe, oder dass er noch fehlt. */
function Satz({ jahr, betrag }: { jahr: number; betrag?: number }) {
  if (betrag === undefined) return <small>Für {jahr} noch kein Betrag</small>;
  return <><b>{euro(betrag)}</b><small>{jahr}</small></>;
}

/**
 * Beitragsstufen anlegen und wieder loswerden – als Liste direkt in der
 * Beitragsverwaltung.
 *
 * Das Entfernen entscheidet die Datenbank, nicht diese Liste: Ob eine Stufe
 * gelöscht, stillgelegt oder erst zum nächsten Jahr vermerkt wird, hängt
 * davon ab, was an ihr hängt. Hier stehen die Zahlen, die zu dieser
 * Entscheidung führen, und hinterher das Ergebnis. Nur die Rückfrage vor dem
 * Entfernen ist ein Fenster – sie soll aufhalten.
 */
export default function Beitragsstufen({ saetze = [] }: { saetze?: { year: number; category: string; amount: number }[] }) {
  const jahr = new Date().getFullYear();
  const { data: stufen = [], isLoading } = useBeitragsstufenStatus(true);
  const { toast } = useToast();
  const qc = useQueryClient();
  const [neuOffen, setNeuOffen] = useState(false);
  const [nachfrage, setNachfrage] = useState<BeitragsstufeStatus | null>(null);

  const alles = () => {
    // Stufen, ihr Stand in der Verwaltung und das Angebot im Aufnahmeantrag.
    qc.invalidateQueries({ queryKey: beitragsstufenSchluessel.alle });
    qc.invalidateQueries({ queryKey: mitgliedSchluessel.beitragssaetze() });
  };

  const sortieren = useReihenfolge("contribution_categories", alles);

  const anlegen = useMutation({
    mutationFn: async (label: string) => {
      // Der Schlüssel wird aus der Beschriftung gebildet. Er steht später in
      // profiles.membership_type und soll dort lesbar sein.
      const key = kurzname(label, { trenner: "_", laenge: 30 });
      if (!key) throw new Error("Die Beschriftung ergibt keinen brauchbaren Schlüssel.");
      await legeBeitragsstufeAn({ key, label, sort_order: naechsterPlatz(stufen) });
    },
    onSuccess: () => {
      setNeuOffen(false);
      alles();
      toast({ variant: "erfolg", title: "Beitragsstufe angelegt" });
    },
    meta: { fehler: "Nicht angelegt" },
  });

  const entfernen = useMutation({
    mutationFn: entferneBeitragsstufe,
    onSuccess: (ergebnis) => {
      alles();
      setNachfrage(null);
      const m = meldung(ergebnis);
      toast({
        title: m.titel,
        description: m.text,
        variant: ergebnis.ok ? undefined : "destructive",
      });
    },
    meta: { fehler: "Nicht entfernt" },
  });

  const wiederAnbieten = useMutation({
    mutationFn: bieteBeitragsstufeWiederAn,
    onSuccess: () => {
      alles();
      toast({ title: "Wird wieder angeboten" });
    },
  });

  return (
    <div className="space-y-3">
      {isLoading ? (
        <div className="py-8 flex justify-center">
          <Loader2 className="animate-spin text-muted-foreground" size={20} />
        </div>
      ) : (
        <SortierbareListe
          eintraege={stufen}
          schluessel={(s) => s.key}
          onReihenfolge={sortieren}
          className="stufenliste"
          zeileClassName="stufe"
        >
          {(s, griff) => (
            <>
              {griff}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium">{s.label}</span>
                  {!s.offered && (
                    <Badge variant="secondary" className="text-xs">Nicht mehr im Antrag</Badge>
                  )}
                  {s.removed_from != null && (
                    <Badge variant="outline" className="text-xs">
                      Läuft aus zum {s.removed_from}
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">{s.members} {s.members === 1 ? "Mitglied" : "Mitglieder"}{s.former_members > 0 && `, ${s.former_members} ehemalige`}</p>
              </div>
              <span className="satz"><Satz jahr={jahr} betrag={saetze.find((x) => x.category === s.key && x.year === jahr)?.amount} /></span>

              {s.removed_from != null ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="shrink-0 h-8 text-xs"
                  onClick={() => wiederAnbieten.mutate(s.key)}
                >
                  <RotateCcw size={13} className="mr-1" /> Zurücknehmen
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  className="weg"
                  onClick={() => setNachfrage(s)}
                  aria-label={`${s.label} entfernen`}
                >
                  <Trash2 size={19} />
                </Button>
              )}
            </>
          )}
        </SortierbareListe>
      )}

      {neuOffen ? (
        <NeueZeile
          label="Beschriftung der neuen Beitragsstufe"
          platzhalter="z. B. Ermäßigt"
          laeuft={anlegen.isPending}
          onAnlegen={(label) => anlegen.mutate(label)}
          onAbbrechen={() => setNeuOffen(false)}
        />
      ) : (
        <Button size="sm" variant="outline" onClick={() => setNeuOffen(true)}>
          <Plus size={14} className="mr-1" /> Stufe hinzufügen
        </Button>
      )}

      <Sicherheitsfrage
        offen={!!nachfrage}
        onSchliessen={() => setNachfrage(null)}
        titel={`${nachfrage?.label} entfernen?`}
        bestaetigen="Entfernen"
        beschaeftigt={entfernen.isPending}
        onBestaetigen={() => nachfrage && entfernen.mutate(nachfrage.key)}
      >
        {nachfrage && nachfrageText(nachfrage)}
      </Sicherheitsfrage>
    </div>
  );
}
