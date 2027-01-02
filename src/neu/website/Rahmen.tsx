import { useLayoutEffect, type CSSProperties, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import TourBeiBedarf from "@/components/onboarding/TourBeiBedarf";
import { useAuth } from "@/hooks/useAuth";
import { useBrandingAnwenden } from "@/hooks/useBranding";
import { useSprache } from "@/hooks/useSprache";
import { pfadOhneSprache } from "@/lib/sprachen.mjs";
import { schalteVorschau } from "@/lib/websiteVorschau";
import Fusszeile from "@/neu/components/Fusszeile";
import Kopfleiste from "@/neu/components/Kopfleiste";
import kopfUndFuss from "@/neu/stil/rahmen.css?inline";
import oeffentlich from "./rahmen.css?inline";

const STIL = `${kopfUndFuss}\n${oeffentlich}`;

/** Zeigen die Wege zu Anfrage und Mitmachen schon selbst oder brauchen sie nicht. */
const OHNE_WEGE = /^\/(fuer-veranstalter|kontakt|mitglied-werden|login|passwort-zuruecksetzen|anmeldung\/.*)?$/;

/**
 * Der Rahmen der neuen öffentlichen Website: schwebende Menüleiste, Inhalt,
 * Fußzeile mit Foto.
 *
 * @param vorschau Nur für Bearbeitende: Hinweis, dass Besucher noch die bisherige Website sehen.
 */
export default function Rahmen({ children, vorschau = false }: { children: ReactNode; vorschau?: boolean }) {
  const { impersonatingRole, stopImpersonation, roleLabels } = useAuth();
  const { sprache, t } = useSprache();
  const { pathname } = useLocation();
  useBrandingAnwenden();

  // Wie im Mitgliederbereich: Außerhalb der neuen Website darf davon nichts
  // übrig bleiben, und ein gewöhnlich eingebundenes Stylesheet bliebe stehen.
  useLayoutEffect(() => {
    const stil = document.createElement("style");
    stil.textContent = STIL;
    document.head.append(stil);
    return () => stil.remove();
  }, []);

  const hinweis = impersonatingRole
    ? { text: `Testansicht als „${roleLabels[impersonatingRole] ?? impersonatingRole}“`, knopf: "Zurück zur eigenen Ansicht", tun: stopImpersonation }
    : vorschau
      ? { text: "Vorschau der neuen Website, nur für dich", knopf: "Beenden", tun: () => schalteVorschau(false) }
      : null;

  return (
    <div className="oeffentlich" style={hinweis ? ({ "--menue-ab": "44px" } as CSSProperties) : undefined}>
      <a
        href="#inhalt"
        lang={sprache}
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100]
          focus:rounded-full focus:bg-white focus:px-5 focus:py-3 focus:font-medium focus:shadow-md"
      >
        {t.zumInhalt}
      </a>
      {hinweis && (
        <div className="vorschauhinweis" lang="de">
          <span>{hinweis.text}</span>
          <button type="button" onClick={hinweis.tun}>{hinweis.knopf}</button>
        </div>
      )}
      <Kopfleiste />
      {/* tabIndex, damit der Sprunglink den Fokus wirklich hierher setzt. */}
      <main id="inhalt" tabIndex={-1}>{children}</main>
      <TourBeiBedarf />
      <Fusszeile offen wege={!OHNE_WEGE.test(pfadOhneSprache(pathname))} />
    </div>
  );
}
