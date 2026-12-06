import { ZWEISPALTIG } from "@/lib/layout";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Loader2, Save } from "lucide-react";
import { useErscheinungsbild } from "./erscheinungsbild/useErscheinungsbild";
import type { Erscheinungsbild } from "./erscheinungsbild/typen";
import { Gemeinnuetzigkeit, Organisationsform, Verein } from "./erscheinungsbild/vereinsangaben";
import { Aussehen } from "./erscheinungsbild/aussehen";
import { Beitraege } from "./erscheinungsbild/beitraege";
import { Versand } from "./erscheinungsbild/versand";

/**
 * Vereinsdaten und Erscheinungsbild.
 *
 * Alles hier stand schon in der Datenbank – nur gab es keine Stelle, an der man
 * es ändern konnte. Für eine Installation, die ein anderer Verein aufsetzt, ist
 * das der Unterschied zwischen „Software" und „unsere Software mit ihrem
 * Namen darauf".
 *
 * Seit Dezember 2026 auf mehrere Dateien verteilt (Ordner erscheinungsbild/):
 * Zustand und Speichern im Haken useErscheinungsbild, jede Gruppe von
 * Abschnitten in einer eigenen Datei, die kleinen Bausteine in teile.tsx.
 * Hier wird nur zusammengesetzt.
 */
export default function ErscheinungsbildAdmin({ teil = "erscheinungsbild" }: {
  /**
   * Die Beitragseinstellungen stehen seit September 2026 im Mitgliederbereich
   * der Verwaltung, der Rest bleibt hier. Beide schreiben in dieselbe Zeile
   * `app_settings`, deshalb eine Komponente mit zwei Ansichten statt zwei
   * Formularen, die sich gegenseitig überschreiben.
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
    /*
     * Zweispaltig ab dem grossen Bildschirm, dieselbe Loesung wie im Profil.
     *
     * Sieben Abschnitte untereinander in einer Spalte hiessen: Wer den
     * Mailversand einstellen will, scrollt an Logo, Farben und Schriften
     * vorbei. `columns` und kein Raster, damit die Aufteilung sich von selbst
     * ausgleicht.
     *
     * Die Reihenfolge im Quelltext ist die auf dem Handy und zugleich die
     * Lesereihenfolge am Desktop: erst wer der Verein ist, dann wie er
     * aussieht, dann was er verwaltet.
     */
    <div>
    <div className={ZWEISPALTIG}>
      {teil === "erscheinungsbild" && (<>
        <Organisationsform e={e} />
        <Verein e={e} />
        <Gemeinnuetzigkeit e={e} />
        <Aussehen e={e} />
      </>)}
      {teil === "beitraege" && <Beitraege e={e} />}
      {teil === "erscheinungsbild" && <Versand e={e} />}
    </div>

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
