import { Link, useLocation } from "react-router-dom";
import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown, Menu, X } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useGastzugang } from "@/hooks/useBibliothekFreigabe";
import { useWebsiteGestaltung } from "@/hooks/useWebsiteGestaltung";
import { useEscape } from "@/hooks/useEscape";
import TourBeiBedarf from "@/components/onboarding/TourBeiBedarf";
import NotificationBell from "@/components/NotificationBell";
import Benutzermenue from "@/components/Benutzermenue";
import { useBrandingAnwenden } from "@/hooks/useBranding";
import { aufgeklappt, type MenuEintrag } from "@/hooks/useSiteMenu";
import { useSiteMenuInSprache } from "@/hooks/useSiteMenuInSprache";
import { useAngeboteneSprachen, useRahmentexte, useSprache } from "@/hooks/useSprache";
import Sprachwahl from "@/components/Sprachwahl";
import { Ladekreis } from "@/components/ui/ladekreis";
import { lazyPage } from "@/lib/nachladen";
import { NEUE_ANSICHT } from "@/lib/neueAnsicht";
import { zielFenster } from "@/lib/zielFenster";

const NeuerRahmen = lazyPage(() => import("@/neu/Rahmen"));
const WebsiteRahmen = lazyPage(() => import("@/neu/website/Rahmen"));

/**
 * Kopf und Fuß um jede Seite. Der Mitgliederbereich bekommt in der neuen
 * Ansicht seinen eigenen Rahmen, auch für Gäste der Bibliothek, die neue
 * Website ebenso.
 */
const Layout = ({ children }: { children: React.ReactNode }) => {
  const intern = /^\/intern(\/|$)/.test(useLocation().pathname);
  const { user, loading } = useAuth();
  const { freigabe } = useGastzugang();
  const { neu, vorschau } = useWebsiteGestaltung();
  if (intern && NEUE_ANSICHT && (user || loading || freigabe)) {
    return <Suspense fallback={<Ladekreis className="min-h-screen" />}><NeuerRahmen>{children}</NeuerRahmen></Suspense>;
  }
  if (!intern && neu) {
    return <Suspense fallback={<div className="min-h-screen" />}><WebsiteRahmen vorschau={vorschau}>{children}</WebsiteRahmen></Suspense>;
  }
  return <BisherigerRahmen>{children}</BisherigerRahmen>;
};

const BisherigerRahmen = ({ children }: { children: React.ReactNode }) => {
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const { user, impersonatingRole, stopImpersonation, roleLabels } = useAuth();
  const {
    org_name,
    org_short_name,
    org_tagline,
    logoUrl,
    logo_in_header,
    footer_navigation_label,
    footer_legal_label,
  } = useBrandingAnwenden();
  // Beide Aufrufe teilen sich eine Abfrage – siehe useSiteMenu.
  const navItems = useSiteMenuInSprache("header");
  const rechtliches = useSiteMenuInSprache("footer_legal");
  // Der Rahmen in der Sprache der Adresse (/en/…, /fr/…). Im
  // Mitgliederbereich ist das immer Deutsch.
  const { sprache, t, pfad } = useSprache();
  const rahmen = useRahmentexte();
  const { sprachen } = useAngeboteneSprachen();
  const untertitel = rahmen["settings:org_tagline"] ?? org_tagline;
  // Die Spaltentitel im Fuss lassen sich in den Vereinsangaben umbenennen.
  // Steht dort die Vorgabe und gibt es keine Übersetzung, kennt die
  // Anwendung das Wort selbst.
  const fussNavigation = rahmen["settings:footer_navigation_label"]
    ?? (footer_navigation_label === "Navigation" ? t.navigation : footer_navigation_label);
  const fussRechtliches = rahmen["settings:footer_legal_label"]
    ?? (footer_legal_label === "Rechtliches" ? t.rechtliches : footer_legal_label);
  const { stufe, kopf, marke, name, leiste } = useEngeKopfzeile([navItems, user, org_short_name, logo_in_header, sprachen.length, sprache]);

  const eng = stufe === "eng";

  // Wird das Fenster breit genug für die ganze Leiste, ist die Klappe weg –
  // sie darf beim nächsten Schmalwerden nicht schon offen dastehen.
  useEffect(() => {
    if (!eng) setMenuOpen(false);
  }, [eng]);

  return (
    <div className="min-h-screen flex flex-col bg-background">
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
      <header lang={sprache} className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        {/* Mindesthöhe statt fester Höhe: Passt die Leiste auf einem breiten
            Bildschirm nicht in eine Zeile, bricht sie um (Stufe „zeilen“), und
            der Kopf wächst mit. */}
        <div ref={kopf} className="container relative flex min-h-16 items-center justify-between gap-6">
          <Link
            ref={marke}
            to={pfad("/")}
            className={`font-serif text-lg font-semibold text-primary tracking-wide flex items-center gap-2 whitespace-nowrap ${
              // Bricht die Leiste um, gibt sie nach – nicht der Name.
              stufe === "zeilen" ? "shrink-0" : "min-w-0"
            }`}
          >
            {logoUrl && logo_in_header && <img src={logoUrl} alt="" className="h-7 w-auto shrink-0" />}
            <span ref={name} className="truncate">{org_short_name}</span>
          </Link>

          {/* Die Leiste steht immer im Dokument, damit sich messen lässt, ob
              sie passt; in der Stufe „eng“ ist sie unsichtbar und nicht per
              Tab erreichbar. Das Aussehen hängt an `data-stufe` statt an
              Klassen aus dem Zustand, weil beim Messen jede Stufe kurz
              anprobiert wird, bevor React zeichnet. */}
          <nav
            ref={leiste}
            aria-label={t.hauptmenue}
            aria-hidden={eng || undefined}
            data-stufe={stufe}
            className={[
              "flex w-max shrink-0 items-center gap-1",
              // dicht und zeilen: weniger Luft um jeden Punkt, bevor etwas umbricht.
              "data-[stufe=dicht]:gap-0 data-[stufe=zeilen]:gap-x-0",
              "[&[data-stufe=dicht]>a]:px-2 [&[data-stufe=dicht]>button]:px-1.5 [&[data-stufe=dicht]>div>button]:px-2",
              "[&[data-stufe=zeilen]>a]:px-2 [&[data-stufe=zeilen]>button]:px-1.5 [&[data-stufe=zeilen]>div>button]:px-2",
              "data-[stufe=zeilen]:w-auto data-[stufe=zeilen]:min-w-0 data-[stufe=zeilen]:shrink",
              "data-[stufe=zeilen]:flex-wrap data-[stufe=zeilen]:justify-end data-[stufe=zeilen]:gap-y-0 data-[stufe=zeilen]:py-1",
              "data-[stufe=eng]:invisible data-[stufe=eng]:absolute data-[stufe=eng]:right-0 data-[stufe=eng]:pointer-events-none",
            ].join(" ")}
          >
            {navItems.map((item) =>
              item.children ? (
                <NavGruppe key={item.path} eintrag={item} />
              ) : (
                <Link
                  key={item.path}
                  to={item.path}
                  {...zielFenster(item)}
                  aria-current={location.pathname === item.path ? "page" : undefined}
                  className={`px-3 py-2 text-sm font-medium rounded-md whitespace-nowrap transition-colors hover:bg-muted hover:text-foreground ${
                    location.pathname === item.path ? "bg-primary/15 text-foreground font-semibold" : "text-muted-foreground"
                  }`}
                >
                  {item.label}{item.opensNew && <span className="sr-only"> {t.neuesFenster}</span>}
                </Link>
              ),
            )}
            {/* Angemeldet steht die Sprache im Benutzermenü – eine Klappe weniger in der Leiste. */}
            {!user && <Sprachwahl className="ml-1" />}
            {user && <NotificationBell />}
            <Benutzermenue />
            <Link
              to={user ? "/intern" : "/login"}
              className={`ml-2 px-3 py-1.5 text-sm font-medium rounded-md border whitespace-nowrap transition-colors ${
                location.pathname.startsWith("/intern")
                  ? "border-primary text-foreground font-semibold bg-primary/10"
                  : "border-border text-foreground hover:bg-muted"
              }`}
            >
              {t.mitgliederbereich}
            </Link>
          </nav>

          <div className={eng ? "flex items-center gap-1" : "hidden"}>
            {user && <NotificationBell />}
            <Benutzermenue />
            <button
              type="button"
              className="p-2 text-foreground"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-label={t.menue}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
        </div>

        {eng && menuOpen && (
          <nav aria-label={t.hauptmenue} className="border-t bg-background px-4 pb-4 pt-2 space-y-1">
            {/* Untermenüs klappen hier nicht auf, sondern stehen eingerückt
                darunter: Auf einem Handy ist Scrollen billiger als Tippen. */}
            {navItems.flatMap((item) =>
              [item, ...(item.children ?? [])].map((punkt) => (
                <Link
                  // Gruppe und Unterpunkt dürfen dasselbe Ziel haben.
                  key={`${punkt === item ? "gruppe" : "punkt"}:${punkt.path}`}
                  to={punkt.path}
                  {...zielFenster(punkt)}
                  aria-current={location.pathname === punkt.path ? "page" : undefined}
                  onClick={() => setMenuOpen(false)}
                  className={`block px-3 py-2 text-sm font-medium rounded-md transition-colors hover:bg-muted ${
                    punkt === item ? "" : "pl-7 text-xs"
                  } ${
                    location.pathname === punkt.path ? "bg-primary/15 text-foreground font-semibold" : "text-muted-foreground"
                  }`}
                >
                  {punkt.label}{punkt.opensNew && <span className="sr-only"> {t.neuesFenster}</span>}
                </Link>
              )),
            )}
            <div className="border-t my-1" />
            <Link
              to={user ? "/intern" : "/login"}
              onClick={() => setMenuOpen(false)}
              className={`block px-3 py-2 text-sm font-medium rounded-md transition-colors hover:bg-muted ${
                location.pathname.startsWith("/intern") ? "bg-primary/15 text-foreground font-semibold" : "text-muted-foreground"
              }`}
            >
              {t.mitgliederbereich}
            </Link>
            {!user && <Sprachwahl art="zeile" className="px-1 pt-1" nachWahl={() => setMenuOpen(false)} />}
          </nav>
        )}
      </header>

      {/* tabIndex, damit der Sprunglink den Fokus wirklich hierher setzt. */}
      <main id="inhalt" tabIndex={-1} className="flex-1 outline-none">{children}</main>
      <TourBeiBedarf />

      <footer lang={sprache} className="border-t bg-card">
        <div className="container py-8 md:py-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div>
              {/* Der Name ist hier Absender, keine Überschrift: Als h3 stand er
                  auf Seiten ohne h2 eine Ebene zu tief. */}
              <p className="font-serif text-lg font-semibold text-primary mb-3">{org_name}</p>
              {untertitel && <p className="text-sm text-muted-foreground">{untertitel}</p>}
            </div>
            <div>
              <h2 className="font-serif text-sm font-semibold mb-3">{fussNavigation}</h2>
              <ul className="space-y-1">
                {navItems.flatMap((item) =>
                  [item, ...(item.children ?? [])].map((punkt) => (
                    <li key={`${punkt === item ? "gruppe" : "punkt"}:${punkt.path}`} className={punkt === item ? "" : "pl-3"}>
                      <Link
                        to={punkt.path}
                        {...zielFenster(punkt)}
                        className="text-sm text-muted-foreground hover:text-primary transition-colors"
                      >
                        {punkt.label}{punkt.opensNew && <span className="sr-only"> {t.neuesFenster}</span>}
                      </Link>
                    </li>
                  )),
                )}
                <li>
                  <Link
                    to={user ? "/intern" : "/login"}
                    className="text-sm text-muted-foreground hover:text-primary transition-colors"
                  >
                    {t.mitgliederbereich}
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h2 className="font-serif text-sm font-semibold mb-3">{fussRechtliches}</h2>
              <ul className="space-y-1">
                {rechtliches.map((item) => (
                  <li key={item.path}>
                    <Link
                      to={item.path}
                      {...zielFenster(item)}
                      className="text-sm text-muted-foreground hover:text-primary transition-colors"
                    >
                      {item.label}{item.opensNew && <span className="sr-only"> {t.neuesFenster}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="mt-8 pt-6 border-t text-center text-xs text-muted-foreground">
            {/* Endet der Name schon auf einen Punkt („e. V.“), keinen zweiten. */}
            © {new Date().getFullYear()} {org_name.replace(/\.$/, "")}. {t.alleRechte}
          </div>
        </div>
      </footer>
    </div>
  );
};

/** Ab hier gilt ein Fenster als Rechner (Tailwinds `lg`). */
const RECHNER_AB = 1024;

/**
 * Wie die Menüleiste dasteht – von „alles in einer Zeile“ bis „hinter dem
 * Knopf".
 */
type Stufe = "weit" | "dicht" | "zeilen" | "eng";

/**
 * Misst, in welcher Stufe die Menüleiste neben den Vereinsnamen passt.
 *
 * Eine feste Bildschirmbreite genügt nicht: Wie viele Punkte ein Verein
 * anlegt, wie lang sein Name und die Übersetzungen sind, weiss nur die
 * Installation, und der Kopf ist höchstens 1400 px breit (`container`), egal
 * wie breit das Fenster ist. Jede Stufe wird erst genommen, wenn die davor
 * nicht reicht:
 *
 *   weit   – wie immer.
 *   dicht  – weniger Luft zwischen den Punkten.
 *   zeilen – nur auf dem Rechner: Die Leiste bricht in eine zweite Zeile um.
 *            Dort ist das besser als ein Knopf, hinter dem man das Menü
 *            suchen muss.
 *   eng    – darunter: das Menü hinter dem Knopf.
 *
 * Gemessen vor dem ersten Zeichnen (`useLayoutEffect`), sonst sähe man die
 * falsche Fassung aufblitzen. Erneut gemessen, wenn sich die Breite ändert,
 * die Schrift nachlädt oder Menü, Name, Sprache und Anmeldung wechseln.
 */
function useEngeKopfzeile(abhaengig: unknown[]) {
  const kopf = useRef<HTMLDivElement>(null);
  const marke = useRef<HTMLAnchorElement>(null);
  const name = useRef<HTMLSpanElement>(null);
  const leiste = useRef<HTMLElement>(null);
  // Zuerst eng: Auf dem Handy ist das ohnehin richtig, und auf dem Rechner
  // wird vor dem Zeichnen umgestellt.
  const [stufe, setStufe] = useState<Stufe>("eng");

  const messen = useCallback(() => {
    const k = kopf.current;
    const m = marke.current;
    const n = name.current;
    const l = leiste.current;
    if (!k || !m || !n || !l) return;
    const stil = getComputedStyle(k);
    const platz = k.clientWidth - parseFloat(stil.paddingLeft) - parseFloat(stil.paddingRight);
    const abstand = parseFloat(stil.columnGap) || 0;
    // Der Name in voller Länge, nicht so, wie er gerade dasteht: Ist er
    // schon gekürzt („D…“), passte die Leiste sonst scheinbar daneben.
    const volleMarke = m.offsetWidth - n.clientWidth + n.scrollWidth;
    // Jede Stufe anprobieren: Das Attribut bestimmt das Aussehen, und in den
    // Stufen „weit“ und „dicht“ ist die Leiste so breit wie ihr Inhalt.
    const passt = (probe: Stufe) => {
      l.dataset.stufe = probe;
      return volleMarke + abstand + l.scrollWidth <= platz + 0.5;
    };
    const neu: Stufe = passt("weit") ? "weit"
      : passt("dicht") ? "dicht"
      : window.innerWidth >= RECHNER_AB ? "zeilen" : "eng";
    // Auch von Hand setzen: Bleibt die Stufe gleich, zeichnet React nicht
    // neu, und das Attribut stünde noch auf der letzten Anprobe.
    l.dataset.stufe = neu;
    setStufe(neu);
  }, []);

  useLayoutEffect(messen, [messen, ...abhaengig]);

  useEffect(() => {
    const k = kopf.current;
    if (!k) return;
    const beobachter = new ResizeObserver(messen);
    beobachter.observe(k);
    // Bis die Vereinsschrift da ist, steht der Name in der Ersatzschrift –
    // die ist oft schmaler.
    void document.fonts?.ready.then(messen);
    return () => beobachter.disconnect();
  }, [messen]);

  return { stufe, kopf, marke, name, leiste };
}

/**
 * Ein Menüpunkt mit einer Ebene Unterpunkte.
 *
 * Öffnet per Klick statt beim Überfahren: Ein Menü, das beim Vorbeiziehen der
 * Maus aufspringt, ist auf einem Touchgerät nicht zu bedienen.
 */
function NavGruppe({ eintrag }: { eintrag: MenuEintrag }) {
  const location = useLocation();
  const [offen, setOffen] = useState(false);
  const huelle = useRef<HTMLDivElement>(null);

  useEscape(offen, () => setOffen(false));
  // Woanders hinklicken schliesst – sonst bleibt die Klappe offen
  // stehen, während man längst weitergelesen hat.
  useEffect(() => {
    if (!offen) return;
    const runter = (e: PointerEvent) => {
      if (!huelle.current?.contains(e.target as Node)) setOffen(false);
    };
    document.addEventListener("pointerdown", runter);
    return () => document.removeEventListener("pointerdown", runter);
  }, [offen]);

  useEffect(() => setOffen(false), [location.pathname]);
  const { t } = useSprache();

  const kinder = eintrag.children ?? [];
  const aktiv = [eintrag, ...kinder].some((p) => location.pathname === p.path);

  return (
    <div className="relative" ref={huelle}>
      <button
        type="button"
        onClick={() => setOffen(!offen)}
        aria-expanded={offen}
        className={`flex items-center gap-1 px-3 py-2 text-sm font-medium rounded-md transition-colors hover:bg-muted hover:text-foreground ${
          aktiv ? "bg-primary/15 text-foreground font-semibold" : "text-muted-foreground"
        }`}
      >
        {eintrag.label}
        <ChevronDown size={14} className={offen ? "rotate-180 transition-transform" : "transition-transform"} />
      </button>

      {offen && (
        <div className="absolute left-0 top-full mt-1 min-w-[12rem] rounded-md border bg-background shadow-md py-1 z-50">
          {/* Der Punkt selbst bleibt anklickbar: Er zeigt auf eine eigene
              Seite, nicht nur auf seine Kinder – außer ein Kind führt schon
              dorthin, siehe `aufgeklappt`. */}
          {aufgeklappt(eintrag).map((punkt) => (
            <Link
              key={punkt.path}
              to={punkt.path}
              {...zielFenster(punkt)}
              aria-current={location.pathname === punkt.path ? "page" : undefined}
              onClick={() => setOffen(false)}
              className={`block px-3 py-2 text-sm transition-colors hover:bg-muted ${
                location.pathname === punkt.path ? "bg-primary/15 text-foreground font-semibold" : "text-muted-foreground"
              } ${punkt === eintrag ? "font-medium" : ""}`}
            >
              {punkt.label}{punkt.opensNew && <span className="sr-only"> {t.neuesFenster}</span>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default Layout;
