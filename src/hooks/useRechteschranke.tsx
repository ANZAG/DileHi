import { useAuth } from "@/hooks/useAuth";
import { Seitenkopf } from "@/components/intern/Seitenkopf";
import { SEITE } from "@/lib/layout";

/**
 * Wartet auf die Rechte und sagt, welches fehlt, statt eine Seite zu zeigen,
 * die man nicht öffnen darf.
 *
 * Die Rechte kommen erst nach der Sitzung nach. Wer `hasPermission` sofort
 * auswertet, sperrt beim ersten Aufbau immer – ein Lesezeichen oder ein
 * Neuladen träfe dann ein Konto, das die Seite öffnen darf. Aus dem laufenden
 * Programm heraus fällt das nicht auf, weil die Rechte dort längst geladen sind.
 *
 * Wer das Recht nicht hat, bekommt eine Seite mit dem Namen des Rechts und dem
 * Weg zurück in den Mitgliederbereich: Eine stumme Umleitung lässt jemanden
 * mit einem geteilten Link ratlos auf der Startseite stehen.
 *
 * @param erlaubt Ergebnis der Rechteprüfung, etwa `hasPermission("admin.access")`.
 * @param recht   Das geprüfte Recht, für die Auskunft; bei mehreren hätte eines
 *   genügt. Ohne Angabe das Recht, den Verwaltungsbereich zu öffnen.
 * @returns Was die Seite stattdessen zeigen soll, oder `null`, wenn sie sich
 *   selbst zeigen darf.
 */
export function useRechteschranke(erlaubt: boolean, recht: string | string[] = "admin.access"): JSX.Element | null {
  const { permissionsLoaded } = useAuth();

  if (!permissionsLoaded) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
        <span className="sr-only">Berechtigungen werden geprüft …</span>
      </div>
    );
  }

  if (!erlaubt) {
    return (
      <div className={SEITE}>
        <Seitenkopf titel="Kein Zugang" fehlendesRecht={recht} />
      </div>
    );
  }

  return null;
}
