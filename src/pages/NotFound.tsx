import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import SEO from "@/components/SEO";
import { useSprache } from "@/hooks/useSprache";
import { useBranding } from "@/hooks/useBranding";
import { kleid } from "@/lib/neueAnsicht";

const NotFound = () => {
  const location = useLocation();
  const { t, pfad } = useSprache();
  const { org_short_name } = useBranding();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className={`flex min-h-[60vh] items-center justify-center ${kleid("bg-muted", "")}`}>
      {/* Der Server antwortet auf unbekannte Adressen mit 404 (public/.htaccess,
          vom Bau ergänzt). Für eine Seite, die erst nach dem Bauen gelöscht
          wurde, weiss er das nicht – dann sagt es diese Zeile. */}
      <SEO title={`${t.nichtGefundenTitel} – ${org_short_name}`} description={t.nichtGefundenText} noindex />
      <div className="text-center">
        {/* Sichtbar die Zahl, vorgelesen der Satz: „404“ allein sagt nur
            denen etwas, die den Fehlercode kennen. */}
        <h1 className="mb-4 text-4xl font-bold">
          <span aria-hidden="true">404</span>
          <span className="sr-only">{t.nichtGefundenTitel}</span>
        </h1>
        <p className="mb-4 text-xl text-muted-foreground">{t.nichtGefundenText}</p>
        <Link to={pfad("/")} className="text-primary underline hover:text-primary/90">
          {t.zurStartseite}
        </Link>
      </div>
    </div>
  );
};

export default NotFound;
