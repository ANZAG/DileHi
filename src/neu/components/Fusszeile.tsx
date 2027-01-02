import { Link, useLocation } from "react-router-dom";
import { useBranding } from "@/hooks/useBranding";
import { useSiteImage } from "@/hooks/useSiteImage";
import { useSiteMenuInSprache } from "@/hooks/useSiteMenuInSprache";
import { useRahmentexte, useSprache } from "@/hooks/useSprache";
import { zielFenster } from "@/lib/zielFenster";

/** Bildplatz in `site_images` für das Foto über der Fußzeile. */
const BILDPLATZ = "fusszeile";

/**
 * Die Fußzeile von Website und Mitgliederbereich: eine Zeile mit Name und
 * Pflichtangaben, darüber ein Foto des Vereins, wenn eines hinterlegt ist. Auf
 * den Arbeitsseiten des Mitgliederbereichs lenkte es nur ab.
 *
 * @param offen Auf der öffentlichen Website: so breit wie deren Inhalt.
 * @param wege  Davor die Wege zu Anfrage und Mitmachen, wo die Seite sie nicht schon selbst zeigt.
 */
export default function Fusszeile({ offen = false, wege = false }: { offen?: boolean; wege?: boolean }) {
  const { org_name, org_tagline, org_claim } = useBranding();
  const { sprache, t, pfad } = useSprache();
  const texte = useRahmentexte();
  const claim = org_claim
    ? texte["settings:org_claim"] ?? org_claim
    : texte["settings:org_tagline"] ?? org_tagline;
  const { pathname } = useLocation();
  const rechtliches = useSiteMenuInSprache("footer_legal");
  const foto = useSiteImage(BILDPLATZ);

  return (
    <footer lang={sprache} className={`schluss${offen ? " offen" : ""}`}>
      {wege && (
        <div className="wege">
          <div>
            <h2>{t.fussAnfrageTitel}</h2>
            <Link className="knopf" to={pfad("/fuer-veranstalter#anfrage")}>{t.fussAnfrageKnopf}</Link>
          </div>
          <div>
            <p>{t.fussMitmachenTitel}</p>
            {t.fussMitmachenText}
            <br />
            <Link to={pfad("/verein#mitmachen")}>{t.fussMitmachenKnopf}</Link>
          </div>
        </div>
      )}
      {foto.src && (offen || /^\/intern\/?$/.test(pathname)) && <img src={foto.src} alt={foto.alt} loading="lazy" />}
      <nav aria-label={t.fusszeile}>
        <span>{org_name} {claim && <span className="claim">{claim}</span>}</span>
        <span>
          <Link to={pfad("/kontakt")}>{t.kontakt}</Link>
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
