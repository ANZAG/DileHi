import { AlertTriangle, Bed, Car, Check, Tent, Users } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { HelperTaskResult } from "./EvalHelperTasks";
import type { AllergyNote } from "./EvalCatering";

/**
 * Ein Bedarfsabgleich: Vorhandenes und Gebrauchtes nebeneinander, denn die
 * Planungsfragen lauten fast alle „reicht X für Y?“, nicht „wie viele X“.
 */
export interface CoverageItem {
  /** "beds" oder "seats"; danach wählt die Kennzahlenreihe die Kachel. */
  key: string;
  label: string;
  /** Was vorhanden ist. */
  have: number;
  /** Was gebraucht wird. */
  need: number;
  /** Einheit im Klartext, z. B. "Schlafplätze". */
  unit: string;
  /** Woher die beiden Zahlen kommen – damit niemand raten muss. */
  hint: string;
}

/**
 * Kennzahlen und Bedarfsabgleich in einer Reihe. Jede Zahl steht nur einmal:
 * Gibt es zu einer Größe einen Abgleich, zeigt ihre Kachel gleich, ob sie reicht.
 */
export function Kennzahlenreihe({
  anmeldungen, zelte, schlafplaetze, fahrzeuge, abgleich,
}: {
  anmeldungen: number;
  zelte: number;
  schlafplaetze: number;
  fahrzeuge: number;
  abgleich: CoverageItem[];
}) {
  const betten = abgleich.find((c) => c.key === "beds");
  const sitze = abgleich.find((c) => c.key === "seats");
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <Kachel icon={<Users size={18} />} label="Anmeldungen" wert={anmeldungen} />
      <Kachel icon={<Tent size={18} />} label="Zelte" wert={zelte} />
      {betten ? (
        <Kachel icon={<Bed size={18} />} label="Schlafplätze" wert={betten.have} bedarf={betten} />
      ) : (
        <Kachel icon={<Bed size={18} />} label="Schlafplätze" wert={schlafplaetze} />
      )}
      {sitze ? (
        <Kachel icon={<Car size={18} />} label="Freie Mitfahrplätze" wert={sitze.have} bedarf={sitze} />
      ) : (
        <Kachel icon={<Car size={18} />} label="Fahrzeuge" wert={fahrzeuge} />
      )}
    </div>
  );
}

function Kachel({ icon, label, wert, bedarf }: { icon: ReactNode; label: string; wert: number; bedarf?: CoverageItem }) {
  const fehlt = bedarf ? bedarf.need - bedarf.have : 0;
  return (
    <div
      className={`rounded-lg border p-3 ${fehlt > 0 ? "border-amber-400/70 bg-amber-50/50 dark:bg-amber-950/20" : ""}`}
      title={bedarf?.hint}
    >
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <span aria-hidden>{icon}</span> {label}
      </div>
      <div className="mt-1 text-2xl font-bold tabular-nums">
        {wert}
        {bedarf && <span className="text-sm font-normal text-muted-foreground"> von {bedarf.need}</span>}
      </div>
      {bedarf && (
        fehlt > 0 ? (
          <p className="mt-0.5 flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
            <AlertTriangle size={12} aria-hidden /> {fehlt} {fehlt === 1 ? "fehlt" : "fehlen"}
          </p>
        ) : (
          <p className="mt-0.5 flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
            <Check size={12} aria-hidden /> reicht
          </p>
        )
      )}
    </div>
  );
}

/**
 * Was vor der Veranstaltung noch zu klären ist: Fehlmengen, Aufgaben ohne
 * genug Leute und Allergien, die die Küche kennen muss.
 *
 * @param zurVersorgung Wechselt zum Reiter mit Verpflegung und Aufgaben.
 */
export function OffenePunkte({
  abgleich, aufgaben, allergien, zurVersorgung,
}: {
  abgleich: CoverageItem[];
  aufgaben: HelperTaskResult[];
  allergien: AllergyNote[];
  zurVersorgung?: () => void;
}) {
  const punkte: string[] = [
    ...abgleich
      .filter((c) => c.need > c.have)
      .map((c) => `${c.label}: ${c.need - c.have} ${c.need - c.have === 1 ? "fehlt" : "fehlen"}`),
    ...aufgaben
      .filter((a) => a.min != null && a.count < a.min)
      .map((a) => `${a.label}: ${a.count} von ${a.min} Personen`),
  ];

  return (
    <section aria-labelledby="offene-punkte" className="rounded-lg border p-4">
      <h3 id="offene-punkte" className="text-sm font-semibold">Offene Punkte</h3>
      {punkte.length === 0 && allergien.length === 0 ? (
        <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
          <Check size={14} aria-hidden className="text-emerald-700 dark:text-emerald-400" /> Nichts offen.
        </p>
      ) : (
        <ul className="mt-2 space-y-1.5 text-sm">
          {punkte.map((p) => (
            <li key={p} className="flex items-start gap-1.5">
              <AlertTriangle size={14} aria-hidden className="mt-0.5 shrink-0 text-amber-700 dark:text-amber-400" /> {p}
            </li>
          ))}
          {allergien.length > 0 && (
            <li className="flex flex-wrap items-center gap-x-2">
              <span>
                {allergien.length === 1 ? "Eine Person nennt" : `${allergien.length} Personen nennen`} Allergien oder Unverträglichkeiten.
              </span>
              {zurVersorgung && (
                <Button variant="link" size="sm" className="h-auto p-0" onClick={zurVersorgung}>
                  Zur Verpflegung
                </Button>
              )}
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
