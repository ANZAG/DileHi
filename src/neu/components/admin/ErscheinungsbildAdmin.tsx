import { useErscheinungsbild } from "@/components/admin/erscheinungsbild/useErscheinungsbild";
import { Gemeinnuetzigkeit, Organisationsform, Verein } from "@/neu/components/admin/erscheinungsbild/vereinsangaben";
import { Kurzfassungen } from "@/neu/components/admin/erscheinungsbild/teile";
import { Aussehen } from "@/neu/components/admin/erscheinungsbild/aussehen";
import { Beitraege } from "@/neu/components/admin/erscheinungsbild/beitraege";
import { Dateiablage, Mailversand } from "@/neu/components/admin/erscheinungsbild/versand";
import type { Erscheinungsbild } from "@/components/admin/erscheinungsbild/useErscheinungsbild";
import { galerieAdresse } from "@/daten/ablage";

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
      pfad ? galerieAdresse(pfad) : null,
  };

  const ort = [entwurf.org_name, entwurf.org_city].filter(Boolean).join(", ");
  const kurz: Record<string, string> = {
    [z.woerter.organisationBestimmt]: ort,
    "Gemeinnützigkeit": entwurf.is_nonprofit ? "Anerkannt" : "Nicht anerkannt",
    "Aussehen": `Logo, Farben und Schriften, ${entwurf.font_headings}`,
    "E-Mail-Versand": `${entwurf.mail_transport === "smtp" ? "Anderer Mailanbieter" : "Microsoft 365"}${entwurf.mail_from_address ? `, ${entwurf.mail_from_address}` : ""}`,
    "Dateiablage": entwurf.file_storage === "sharepoint" ? "SharePoint" : "In der Anwendung",
  };

  return (
    <Kurzfassungen.Provider value={{ kurz, offen: teil === "beitraege" ? undefined : z.woerter.organisationBestimmt }}>
      {teil === "beitraege" ? <Beitraege e={e} /> : (
        <div className="aufklapperliste einstellungen">
          <Verein e={e} />
          <Organisationsform e={e} />
          <Gemeinnuetzigkeit e={e} />
          <Aussehen e={e} />
          <Mailversand e={e} />
          <Dateiablage e={e} />
        </div>
      )}
      {/* Erst wenn etwas zu speichern ist, kommt die Leiste, dann aber unübersehbar. */}
      {e.ungespeichert && (
        <div className="speicherleiste" role="status">
          <span>Noch nicht gespeichert</span>
          <button type="button" onClick={() => setEntwurf(data ?? entwurf)}>Verwerfen</button>
          <button type="button" className="schwarz" disabled={speichern.isPending} onClick={() => speichern.mutate(entwurf)}>Speichern</button>
        </div>
      )}
    </Kurzfassungen.Provider>
  );
}
