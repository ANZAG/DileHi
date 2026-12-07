import { REIHE, SPALTE, ZWEISPALTIG } from "@/lib/layout";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Loader2, Save } from "lucide-react";
import { useErscheinungsbild } from "./erscheinungsbild/useErscheinungsbild";
import type { Erscheinungsbild } from "./erscheinungsbild/typen";
import { Gemeinnuetzigkeit, Organisationsform, Verein } from "./erscheinungsbild/vereinsangaben";
import { Aussehen } from "./erscheinungsbild/aussehen";
import { Beitraege } from "./erscheinungsbild/beitraege";
import { Dateiablage, Mailversand } from "./erscheinungsbild/versand";

/**
 * Verwaltungsseite für Vereinsdaten und Erscheinungsbild.
 *
 * Setzt nur zusammen: Zustand und Speichern stehen in `useErscheinungsbild`,
 * die Abschnitte in eigenen Dateien unter erscheinungsbild/.
 */
export default function ErscheinungsbildAdmin({ teil = "erscheinungsbild" }: {
  /**
   * Welche Ansicht: die Beitragseinstellungen (im Mitgliederbereich der
   * Verwaltung) oder der Rest. Beide schreiben in dieselbe Zeile
   * `app_settings`, deshalb eine Komponente statt zwei Formularen, die sich
   * gegenseitig überschreiben.
   */
  teil?: "erscheinungsbild" | "beitraege";
}) {
  const z = useErscheinungsbild();

  if (z.isLoading || !z.entwurf) {
    return <p className="py-8 text-center text-sm text-muted-foreground">Lade Einstellungen …</p>;
  }

  const { entwurf, setEntwurf, data, speichern } = z;
  const e: Erscheinungsbild = {
    ...z,
    entwurf,
    setze: (patch) => setEntwurf({ ...entwurf, ...patch }),
    // Der Probeversand liest die Einstellungen aus der Datenbank, nicht aus
    // diesem Formular. Ohne den Hinweis testet man den alten Stand und wundert
    // sich, dass die Aenderung nichts bewirkt.
    ungespeichert: JSON.stringify(entwurf) !== JSON.stringify(data),
    bildAdresse: (pfad) =>
      pfad ? supabase.storage.from("gallery").getPublicUrl(pfad).data.publicUrl : null,
  };

  return (
    <div>
      {teil === "erscheinungsbild" && (
        // Feste Spalten statt `columns`: „Aussehen“ ist so lang und lässt sich
        // nicht teilen, dass der Ausgleich alles Folgende nach rechts schob.
        <div className={REIHE}>
          <div className={SPALTE}>
            <Organisationsform e={e} />
            <Verein e={e} />
            <Gemeinnuetzigkeit e={e} />
            <Dateiablage e={e} />
          </div>
          <div className={SPALTE}>
            <Aussehen e={e} />
            <Mailversand e={e} />
          </div>
        </div>
      )}
      {teil === "beitraege" && (
        <div className={ZWEISPALTIG}>
          <Beitraege e={e} />
        </div>
      )}

      {/* Der Knopf bleibt beim Scrollen sichtbar – die Seite ist lang, und ein
          Speichern-Knopf, den man erst suchen muss, wird vergessen. */}
      <div className="flex justify-end sticky bottom-4 z-10 mt-4 lg:mt-0">
        <Button
          className="shadow-lg"
          disabled={speichern.isPending}
          onClick={() => speichern.mutate(entwurf)}
        >
          {speichern.isPending ? <Loader2 size={15} className="mr-1 animate-spin" /> : <Save size={15} className="mr-1" />}
          Speichern
        </Button>
      </div>
    </div>
  );
}
