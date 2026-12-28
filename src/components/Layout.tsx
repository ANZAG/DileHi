import { useLocation } from "react-router-dom";
import type { CSSProperties } from "react";
import { useAuth } from "@/hooks/useAuth";
import TourBeiBedarf from "@/components/onboarding/TourBeiBedarf";
import Fusszeile from "@/components/Fusszeile";
import Kopfleiste from "@/components/Kopfleiste";
import { useBrandingAnwenden } from "@/hooks/useBranding";
import { useSprache } from "@/hooks/useSprache";
import "@/components/rahmen.css";

/** Der Rahmen jeder Seite: Menüleiste, Inhalt, Fußzeile. */
const Layout = ({ children }: { children: React.ReactNode }) => {
  const intern = useLocation().pathname.startsWith("/intern");
  const { impersonatingRole, stopImpersonation, roleLabels } = useAuth();
  const { sprache, t } = useSprache();
  useBrandingAnwenden();

  return (
    <div
      className="min-h-screen flex flex-col bg-background"
      // Der Hinweis auf die Testansicht steht über der schwebenden Leiste.
      style={impersonatingRole ? ({ "--menue-ab": "44px" } as CSSProperties) : undefined}
    >
      {/* Wer mit der Tastatur kommt, müsste sonst bei jeder Seite erst durch
          das ganze Menü. */}
      <a
        href="#inhalt"
        lang={sprache}
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100]
          focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium
          focus:shadow-md focus:ring-2 focus:ring-ring"
      >
        {t.zumInhalt}
      </a>
      {impersonatingRole && (
        <div className="bg-amber-500 text-amber-950 text-center py-2 px-4 text-sm font-semibold flex items-center justify-center gap-3 z-[60]">
          <span>🔍 Testansicht: Rolle „{roleLabels[impersonatingRole] ?? impersonatingRole}“</span>
          <button
            onClick={stopImpersonation}
            className="underline hover:no-underline font-bold"
          >
            Zurück zur eigenen Ansicht
          </button>
        </div>
      )}
      <Kopfleiste />

      {/* tabIndex, damit der Sprunglink den Fokus wirklich hierher setzt. */}
      <main id="inhalt" tabIndex={-1} className="flex-1 outline-none">{children}</main>
      <TourBeiBedarf />

      <Fusszeile kurz={intern} />
    </div>
  );
};

export default Layout;
