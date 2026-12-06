import { Zap } from "lucide-react";

/**
 * Hinweis an einem Kasten, dessen Änderungen sofort in die Datenbank gehen.
 *
 * Auf dem Profil stehen beide Arten nebeneinander: Kästen, die erst der Knopf
 * „Speichern“ schreibt, und solche, die beim Klicken schon geschrieben haben.
 * Ohne Hinweis sieht man einem Kasten nicht an, welcher er ist.
 */
export function SofortGespeichert() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs font-normal text-muted-foreground align-middle">
      <Zap size={11} aria-hidden="true" /> sofort gespeichert
    </span>
  );
}
