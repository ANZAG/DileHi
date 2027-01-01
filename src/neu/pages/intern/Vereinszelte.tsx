import { useMemo } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Abschnitt } from "@/neu/components/anmeldung/Dashboard";
import { zeltgroesse } from "@/neu/components/anmeldung/Grundriss";
import Standardaufbau from "@/neu/components/zelte/Standardaufbau";
import WeitereZelte from "@/neu/components/zelte/WeitereZelte";
import { alsEintrag, type EigenesZelt } from "@/components/evaluation/lagerzelte";
import { Seitenkopf } from "@/neu/components/intern/Seitenkopf";
import {
  musterAus, speichereStandardaufbau, speichereVereinszelt, useVereinszelte, vereinszeltSchluessel, type Aufbauplatz,
} from "@/daten/vereinszelte";
import { useAuth } from "@/hooks/useAuth";
import { useRechteschranke } from "@/hooks/useRechteschranke";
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
      <Seitenkopf
        krumen={[{ label: "Veranstaltungen", to: "/intern/veranstaltungen" }, { label: "Zeltplaner", to: "/intern/zeltplaner" }]}
        titel="Zelte des Vereins"
        untertitel="Was du hier änderst, gilt für alle Veranstaltungen."
      />
      {isLoading ? null : (
        <>
          {aktive.length > 0 && <Standardaufbau zelte={aktive} onWechsel={stelleAuf.mutate} />}
          <WeitereZelte
            titel="Bestand" neu="Neues Zelt" abgang="Haben wir nicht mehr"
            zelte={aktive.map(alsEintrag)}
            onEintragen={trageEin.mutate}
            onHerausnehmen={(id) => wechsleBestand.mutate({ id, retired: true })}
          />
          {ausgemusterte.length > 0 && (
            <Abschnitt titel="Haben wir nicht mehr">
              <ul className="einkauf ausgemustert">
                {ausgemusterte.map((z) => (
                  <li key={z.id}><p><b>{z.name}</b><small>{zeltgroesse(z)}</small></p><button type="button" className="textknopf" onClick={() => wechsleBestand.mutate({ id: z.id, retired: false })}>Zurückholen</button></li>
                ))}
              </ul>
            </Abschnitt>
          )}
        </>
      )}
    </div>
  );
}
