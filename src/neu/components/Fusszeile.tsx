import { Link, useLocation } from "react-router-dom";
import { useBranding } from "@/hooks/useBranding";
import { useSiteImage } from "@/hooks/useSiteImage";
import { useSiteMenuInSprache } from "@/hooks/useSiteMenuInSprache";
import { useSprache } from "@/hooks/useSprache";
import { zielFenster } from "@/lib/zielFenster";

/** Bildplatz in `site_images` für das Foto über der Fußzeile. */
const BILDPLATZ = "fusszeile";

/**
 * Die Fußzeile des Mitgliederbereichs: eine Zeile mit Name und Pflichtangaben.
 * Auf der Übersicht steht darüber ein Foto des Vereins, wenn eines hinterlegt
 * ist. Auf den Arbeitsseiten lenkte es nur ab.
 */
export default function Fusszeile() {
  const { org_name, org_tagline, org_claim } = useBranding();
  const claim = org_claim || org_tagline;
  const { t } = useSprache();
  const { pathname } = useLocation();
  const rechtliches = useSiteMenuInSprache("footer_legal");
  const foto = useSiteImage(BILDPLATZ);

  return (
    <footer className="schluss">
      {foto.src && /^\/intern\/?$/.test(pathname) && <img src={foto.src} alt={foto.alt} loading="lazy" />}
      <nav aria-label={t.fusszeile}>
        <span>{org_name} {claim && <span className="claim">{claim}</span>}</span>
        <span>
          <Link to="/kontakt">{t.kontakt}</Link>
          {rechtliches.map((e) => (
            <Link key={e.path} to={e.path} {...zielFenster(e)}>
              {e.label}{e.opensNew && <span className="sr-only"> {t.neuesFenster}</span>}
            </Link>
          ))}
        </span>
      </nav>
    </footer>
  );
}
