import { Link } from "react-router-dom";
import { useBranding } from "@/hooks/useBranding";
import { useSiteImage } from "@/hooks/useSiteImage";
import { useSiteMenuInSprache } from "@/hooks/useSiteMenuInSprache";
import { useRahmentexte, useSprache } from "@/hooks/useSprache";
import { zielFenster } from "@/lib/zielFenster";

/** Bildplatz in `site_images` für das Foto hinter der Fußzeile. */
const BILDPLATZ = "fusszeile";

/**
 * Die Fußzeile: ein Foto des Vereins mit einem Feld aus Milchglas. Ohne
 * hinterlegtes Foto steht nur das Feld da.
 *
 * @param kurz Nur Name und Pflichtangaben. Im Mitgliederbereich muss niemand
 *             mehr für eine Anfrage oder den Beitritt gewonnen werden.
 */
export default function Fusszeile({ kurz = false }: { kurz?: boolean }) {
  const { org_name, org_tagline } = useBranding();
  const { sprache, t, pfad } = useSprache();
  const rahmen = useRahmentexte();
  const rechtliches = useSiteMenuInSprache("footer_legal");
  const foto = useSiteImage(BILDPLATZ);
  const claim = rahmen["settings:org_tagline"] ?? org_tagline;

  return (
    <footer lang={sprache} className={`schluss ${kurz ? "kurz" : ""}`}>
      {foto.src && <img src={foto.src} alt={foto.alt} loading="lazy" />}
      <div className="glas">
        {!kurz && (
          <>
            <div>
              <h2>{t.fussAnfrageTitel}</h2>
              <Link className="knopf" to={pfad("/kontakt")}>{t.fussAnfrageKnopf}</Link>
            </div>
            <div className="zwei">
              <p>{t.fussMitmachenTitel}</p>
              {t.fussMitmachenText}
              <br />
              <Link to={pfad("/mitglied-werden")}>{t.fussMitmachenKnopf}</Link>
            </div>
          </>
        )}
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
      </div>
    </footer>
  );
}
