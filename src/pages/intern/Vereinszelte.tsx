import { useMemo } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Undo2 } from "lucide-react";
import EigeneZelte from "@/components/evaluation/EigeneZelte";
import Standardaufbau from "@/components/evaluation/Standardaufbau";
import { alsEintrag, type EigenesZelt } from "@/components/evaluation/lagerzelte";
import { Seitenkopf } from "@/components/intern/Seitenkopf";
import { Button } from "@/components/ui/button";
import { Gruppentitel } from "@/components/ui/label";
import { Ladekreis } from "@/components/ui/ladekreis";
import {
  musterAus, speichereStandardaufbau, speichereVereinszelt, useVereinszelte, vereinszeltSchluessel, type Aufbauplatz,
} from "@/daten/vereinszelte";
import { useAuth } from "@/hooks/useAuth";
import { useRechteschranke } from "@/hooks/useRechteschranke";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import { SEITE } from "@/lib/layout";

const alsZahl = (mass: EigenesZelt["length"]) => (mass ? Number(mass) : null);

/** Die Zelte des Vereins pflegen und festlegen, wie sie üblicherweise stehen. */
export default function Vereinszelte() {
  const { hasPermission } = useAuth();
  const schranke = useRechteschranke(hasPermission("events.moderate"), "events.moderate");
  const { data: zelte, isLoading } = useVereinszelte();
  const qc = useQueryClient();
  const onSuccess = () => qc.invalidateQueries({ queryKey: vereinszeltSchluessel.alle });

  const trageEin = useMutation({
    mutationFn: ({ id, name, shape, diameter, length, width, guyRope }: EigenesZelt) =>
      speichereVereinszelt({ id, name, shape, diameter: alsZahl(diameter), length: alsZahl(length), width: alsZahl(width), guy_rope: guyRope }),
    onSuccess,
    meta: { fehler: "Zelt nicht gespeichert" },
  });
  const wechsleBestand = useMutation({
    mutationFn: ({ id, retired }: { id: string; retired: boolean }) => musterAus(id, retired),
    onSuccess,
    meta: { fehler: "Nicht geändert" },
  });
  const stelleAuf = useMutation({
    mutationFn: (plaetze: Record<string, Aufbauplatz> | null) => speichereStandardaufbau(plaetze),
    onSuccess,
    meta: { fehler: "Standardaufbau nicht gespeichert" },
  });

  const aktive = useMemo(() => zelte?.filter((z) => !z.retired) ?? [], [zelte]);
  const ausgemusterte = zelte?.filter((z) => z.retired) ?? [];

  if (schranke) return schranke;
  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <Seitenkopf
          krumen={[{ label: "Veranstaltungen", to: "/intern/veranstaltungen" }, { label: "Zeltplaner", to: "/intern/zeltplaner" }]}
          titel="Zelte des Vereins"
          untertitel="Schieb die Zelte so hin, wie ihr sie üblicherweise aufbaut. Jeder neue Lagerplan beginnt damit, alle weiteren Zelte kommen in die Lücken und ringsum."
        />
        {isLoading ? <Ladekreis text="Zelte werden geladen …" /> : (
          <div className="grid gap-8 lg:grid-cols-[3fr_2fr]">
            <section aria-label="Standardaufbau" className="min-w-0">
              {aktive.length > 0
                ? <Standardaufbau zelte={aktive} onWechsel={stelleAuf.mutate} />
                : <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Noch keine Zelte. Trag das erste ein, dann kannst du es hier aufstellen.</p>}
            </section>
            <section aria-label="Bestand" className="min-w-0 space-y-6">
              <EigeneZelte
                titel="Neues Zelt"
                taetigkeit="Eintragen"
                abgang="ausmustern"
                zelte={aktive.map(alsEintrag)}
                onEintragen={trageEin.mutate}
                onHerausnehmen={(id) => wechsleBestand.mutate({ id, retired: true })}
              />
              {ausgemusterte.length > 0 && (
                <div>
                  <Gruppentitel className="block text-sm">Haben wir nicht mehr</Gruppentitel>
                  <ul className="divide-y text-sm text-muted-foreground">
                    {ausgemusterte.map((z) => (
                      <li key={z.id} className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 break-words">{z.name}</span>
                        <Button variant="ghost" size="sm" className="min-h-11" aria-label={`${z.name} zurückholen`} onClick={() => wechsleBestand.mutate({ id: z.id, retired: false })}>
                          <Undo2 size={16} className="mr-1.5" /> Zurückholen
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
