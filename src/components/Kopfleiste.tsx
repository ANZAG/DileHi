import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import Benutzermenue from "@/components/Benutzermenue";
import NotificationBell from "@/components/NotificationBell";
import Sprachwahl from "@/components/Sprachwahl";
import { useAuth } from "@/hooks/useAuth";
import { useBranding } from "@/hooks/useBranding";
import { aufgeklappt, type MenuEintrag } from "@/hooks/useSiteMenu";
import { useSiteMenuInSprache } from "@/hooks/useSiteMenuInSprache";
import { useSprache } from "@/hooks/useSprache";
import { zielFenster } from "@/lib/zielFenster";

/** Dieser Menüpunkt steht für Besucher als dunkler Knopf am Ende der Leiste. */
const ANFRAGE = "/fuer-veranstalter";

/**
 * Die schwebende Menüleiste aus Milchglas.
 *
 * Das Vereinslogo führt zur Startseite, deshalb steht sie nicht noch einmal als
 * Menüpunkt da. Glocke und Konto bleiben auch auf dem Handy sichtbar, der Rest
 * liegt dort hinter dem Knopf „Menü“.
 */
export default function Kopfleiste() {
  const ort = useLocation();
  const { user } = useAuth();
  const { org_name, org_short_name, logoUrl } = useBranding();
  const { sprache, t, pfad } = useSprache();
  const eintraege = useSiteMenuInSprache("header").filter((e) => e.path !== pfad("/"));
  const [offen, setOffen] = useState(false);

  useEffect(() => setOffen(false), [ort.pathname]);
  useEffect(() => {
    if (!offen) return;
    const taste = (e: KeyboardEvent) => e.key === "Escape" && setOffen(false);
    document.addEventListener("keydown", taste);
    return () => document.removeEventListener("keydown", taste);
  }, [offen]);

  const istAnfrage = (e: MenuEintrag) => e.path === pfad(ANFRAGE);
  const anfrage = eintraege.find(istAnfrage);
  const verweis = (e: MenuEintrag, klasse?: string) => (
    <Link
      key={e.path}
      to={e.path}
      {...zielFenster(e)}
      className={klasse}
      aria-current={ort.pathname === e.path ? "page" : undefined}
      onClick={() => setOffen(false)}
    >
      {e.label}{e.opensNew && <span className="sr-only"> {t.neuesFenster}</span>}
    </Link>
  );

  return (
    <header lang={sprache} className={`menue glas ${offen ? "offen" : ""}`}>
      <Link to={pfad("/")} className="heim" aria-label={`${org_name}, ${t.startseite}`}>
        {logoUrl ? <img src={logoUrl} alt="" /> : org_short_name}
      </Link>
      <nav id="hauptmenue" className="links" aria-label={t.hauptmenue}>
        {eintraege.filter((e) => !istAnfrage(e)).map((e) => (e.children ? <NavGruppe key={e.path} eintrag={e} /> : verweis(e)))}
        <Link
          to={user ? "/intern" : "/login"}
          aria-current={ort.pathname.startsWith("/intern") ? "true" : undefined}
          onClick={() => setOffen(false)}
        >
          {t.mitglieder}
        </Link>
        {anfrage && verweis(anfrage, user ? "nur-klein" : "an")}
      </nav>
      <div className="konto">
        {!user && <Sprachwahl />}
        {user && <NotificationBell />}
        <Benutzermenue />
      </div>
      {/* Mitglieder fragen den eigenen Verein nicht an; für sie steht der Punkt nur im ausgeklappten Menü. */}
      {anfrage && !user && verweis(anfrage, "an")}
      <button type="button" className="auf" aria-expanded={offen} aria-controls="hauptmenue" onClick={() => setOffen(!offen)}>
        {offen ? t.schliessen : t.menue}
      </button>
    </header>
  );
}

/**
 * Ein Menüpunkt mit einer Ebene Unterpunkte.
 *
 * Öffnet per Klick statt beim Überfahren: Ein Menü, das beim Vorbeiziehen der
 * Maus aufspringt, ist auf einem Touchgerät nicht zu bedienen.
 */
function NavGruppe({ eintrag }: { eintrag: MenuEintrag }) {
  const ort = useLocation();
  const { t } = useSprache();
  const [offen, setOffen] = useState(false);
  const huelle = useRef<HTMLDivElement>(null);

  useEffect(() => setOffen(false), [ort.pathname]);
  useEffect(() => {
    if (!offen) return;
    const runter = (e: PointerEvent) => {
      if (!huelle.current?.contains(e.target as Node)) setOffen(false);
    };
    const taste = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOffen(false);
    };
    document.addEventListener("pointerdown", runter);
    document.addEventListener("keydown", taste);
    return () => {
      document.removeEventListener("pointerdown", runter);
      document.removeEventListener("keydown", taste);
    };
  }, [offen]);

  return (
    <div className="relative" ref={huelle}>
      <button type="button" className="gap-1" onClick={() => setOffen(!offen)} aria-expanded={offen}>
        {eintrag.label}
        <ChevronDown size={14} aria-hidden className={`transition-transform ${offen ? "rotate-180" : ""}`} />
      </button>
      {offen && (
        <div className="absolute left-0 top-full z-50 mt-2 min-w-[12rem] rounded-3xl bg-white p-2 shadow-lg">
          {aufgeklappt(eintrag).map((punkt) => (
            <Link
              key={punkt.path}
              to={punkt.path}
              {...zielFenster(punkt)}
              aria-current={ort.pathname === punkt.path ? "page" : undefined}
              className="block rounded-full px-4 py-2.5 hover:bg-black/5"
            >
              {punkt.label}{punkt.opensNew && <span className="sr-only"> {t.neuesFenster}</span>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
