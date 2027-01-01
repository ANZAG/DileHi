import { FeldBaukasten } from "@/neu/components/admin/FeldBaukasten";
import { aufnahmeSchluessel } from "@/daten/aufnahme";
import { istKernfeld, useAntragsfelder, type Antragsfeld } from "@/hooks/useAntragsfelder";
import { useFeldEntwurf } from "@/hooks/useFeldEntwurf";

const KEINE: Antragsfeld[] = [];

/**
 * Die Felder des Aufnahmeantrags.
 *
 * Tragende Felder lassen sich nicht löschen: Aus Vorname, Nachname und E-Mail
 * entsteht das Konto, Anschrift und Geburtsdatum wandern ins Profil.
 * Umbenennen, Umsortieren und Hilfetexte gehen.
 */
export default function AntragsfelderAdmin() {
  const { data: gespeichert = KEINE, isLoading } = useAntragsfelder();
  const entwurf = useFeldEntwurf({
    tabelle: "application_fields",
    schluessel: aufnahmeSchluessel.felder(),
    gespeichert,
  });

  if (isLoading) {
    return <p className="py-8 text-center text-sm text-muted-foreground">Lade Felder …</p>;
  }
  if (gespeichert.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Keine Felder gefunden. Gib bitte der Person Bescheid, die eure Seite technisch betreut.
      </p>
    );
  }

  return (
    <FeldBaukasten
      entwurf={entwurf}
      darfEntfernen={(feld) => !istKernfeld(feld)}
      leer="Noch keine Felder."
      danach="Darunter folgen im Antrag noch Mitgliedsart und Beitrag sowie die Zustimmungen zu Satzung und Datenverarbeitung."
      einleitung={
        <p className="text-sm text-muted-foreground max-w-prose">
          Felder mit dem Vermerk „fest“ braucht jeder Antrag: Du kannst sie umbenennen und verschieben, aber nicht entfernen. Mitgliedsart und Beitrag stellst du unter „Beiträge“ ein, die Zustimmungstexte unter „Texte“.
        </p>
      }
    />
  );
}
