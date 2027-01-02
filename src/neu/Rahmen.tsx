import { useLayoutEffect, type CSSProperties, type ReactNode } from "react";
import TourBeiBedarf from "@/components/onboarding/TourBeiBedarf";
import { useAuth } from "@/hooks/useAuth";
import { useBrandingAnwenden } from "@/hooks/useBranding";
import { useSprache } from "@/hooks/useSprache";
import { useBereichsfarbe } from "@/neu/hooks/useBereichsfarbe";
import Fusszeile from "./components/Fusszeile";
import Kopfleiste from "./components/Kopfleiste";
import band from "./stil/band.css?inline";
import bibliothek from "./stil/bibliothek.css?inline";
import rahmen from "./stil/rahmen.css?inline";
import seiten from "./stil/seiten.css?inline";
import breite from "./stil/breite.css?inline";
import spiele from "./stil/spiele.css?inline";
import uebungen from "./stil/uebungen.css?inline";
import start from "./stil/start.css?inline";
import verwaltung from "./stil/verwaltung.css?inline";
import werkstatt from "./stil/werkstatt.css?inline";

const STIL = [rahmen, start, verwaltung, seiten, bibliothek, band, spiele, uebungen, werkstatt, breite].join("\n");

/**
 * Der Rahmen jeder Seite im neuen Mitgliederbereich: schwebende Menüleiste,
 * Inhalt, kurze Fußzeile.
 */
export default function Rahmen({ children }: { children: ReactNode }) {
  const { impersonatingRole, stopImpersonation, roleLabels } = useAuth();
  const { sprache, t } = useSprache();
  const bereich = useBereichsfarbe();
  useBrandingAnwenden();

  // Die Regeln gelten auch für Fenster und Hinweise außerhalb dieses Rahmens.
  // Auf den öffentlichen Seiten darf davon nichts übrig bleiben, und ein
  // gewöhnlich eingebundenes Stylesheet bliebe nach dem Wechsel dorthin stehen.
  useLayoutEffect(() => {
    const stil = document.createElement("style");
    stil.textContent = STIL;
    document.head.append(stil);
    return () => stil.remove();
  }, []);

  return (
    <div
      // Die kleinste Fensterhöhe: Mit `100vh` ließe sich auf dem iPhone auch eine fast leere Seite um die Höhe der Adressleiste rollen.
      className="min-h-svh flex flex-col bg-background"
      data-bereich={bereich}
      // Der Hinweis auf die Testansicht steht über der schwebenden Leiste.
      style={impersonatingRole ? ({ "--menue-ab": "44px" } as CSSProperties) : undefined}
    >
      {/* Wer mit der Tastatur kommt, müsste sonst bei jeder Seite erst durch
          das ganze Menü. */}
      <a
        href="#inhalt"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100]
          focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium
          focus:shadow-md focus:ring-2 focus:ring-ring"
        lang={sprache}
      >
        {t.zumInhalt}
      </a>
      {impersonatingRole && (
        <div className="bg-amber-500 text-amber-950 text-center py-2 px-4 text-sm font-semibold flex items-center justify-center gap-3 z-[60]">
          <span>Testansicht als „{roleLabels[impersonatingRole] ?? impersonatingRole}“</span>
          <button type="button" onClick={stopImpersonation} className="underline hover:no-underline font-bold">
            Zurück zur eigenen Ansicht
          </button>
        </div>
      )}
      <Kopfleiste />

      {/* tabIndex, damit der Sprunglink den Fokus wirklich hierher setzt. */}
      <main id="inhalt" tabIndex={-1} className="neu flex-1 outline-none">{children}</main>
      <TourBeiBedarf />

      <Fusszeile />
    </div>
  );
}
