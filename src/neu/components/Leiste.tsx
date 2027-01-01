import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronLeft, House, LayoutGrid, Minus, Settings, type LucideIcon } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { passenAlle, tourVon, useAlle, useAnstehendes, useBereiche, useSchmal, vorn } from "@/neu/hooks/useBereiche";

/** Eine Zeile der Leiste: Verweis oder Knopf, je nach Ziel. */
export function Eintrag({ icon: Bild, titel, ziel, tour, wert = 0, art, hier }: {
  icon: LucideIcon; titel: string; ziel: string | (() => void); tour?: string; wert?: number; art?: string; hier?: boolean;
}): ReactNode {
  const inhalt = <><Bild aria-hidden strokeWidth={1.7} /><span>{titel}</span>{wert > 0 && <u>{wert}<span className="sr-only"> offen</span></u>}</>;
  return typeof ziel === "string"
    ? <Link to={ziel} data-tour={tour} data-name={titel} className={art} aria-current={hier ? "page" : undefined}>{inhalt}</Link>
    : <button type="button" onClick={ziel} className={art}>{inhalt}</button>;
}

/** Schaltet zwischen den wichtigsten und allen Bereichen um. */
export function AlleBereiche({ alle, setAlle }: { alle: boolean; setAlle: (an: boolean) => void }) {
  return (
    <button type="button" className="mehr" data-tour="knopf-alle" data-name={alle ? "Weniger zeigen" : "Alle Bereiche"} aria-expanded={alle} onClick={() => setAlle(!alle)}>
      {alle ? <Minus aria-hidden strokeWidth={1.7} /> : <LayoutGrid aria-hidden strokeWidth={1.7} />}
      <span>{alle ? "Weniger zeigen" : "Alle Bereiche"}</span>
    </button>
  );
}

/** Hülle beider Leisten. Der Pfeil zum Ein- und Ausklappen sitzt außen am Rand, damit er beim Rollen der Leiste stehen bleibt. */
export function Leistenrahmen({ name, schmal, setSchmal, children }: { name: string; schmal: boolean; setSchmal: (an: boolean) => void; children: ReactNode }) {
  const text = schmal ? "Ausklappen" : "Einklappen";
  return (
    <div className={`halter ${schmal ? "schmal" : ""}`}>
      <nav className="leiste glas" aria-label={name}>{children}</nav>
      <button type="button" className="klappe" data-name={text} aria-expanded={!schmal} aria-label={`Leiste ${text.toLowerCase()}`} onClick={() => setSchmal(!schmal)}>
        <i aria-hidden><svg viewBox="0 0 26 84"><path d="M0 0C0 20 26 17 26 38V46C26 67 0 64 0 84Z" /></svg></i>
        <ChevronLeft aria-hidden strokeWidth={2} />
      </button>
    </div>
  );
}

/**
 * Die Leiste am linken Rand des Mitgliederbereichs, auf jeder Seite dieselbe.
 *
 * Profil und Abmelden fehlen hier: Sie stehen im Kontomenü der Kopfleiste, und
 * jede Funktion soll nur einen Knopf je Seite haben.
 */
export function Leiste({ alle: von, setAlle: setVon }: { alle?: boolean; setAlle?: (an: boolean) => void }) {
  const { hasPermission } = useAuth();
  const { pathname, search } = useLocation();
  const { wartet } = useAnstehendes();
  const bereiche = useBereiche();
  const [schmal, setSchmal] = useSchmal();
  const [eigenes, setEigenes] = useAlle();
  const alle = von ?? eigenes;
  const ist = (pfad: string) => pathname + search === pfad || pathname === pfad || pathname.startsWith(`${pfad}/`)
    // Der Zeltplaner gehört zu den Veranstaltungen.
    || (pfad === "/intern/veranstaltungen" && pathname.startsWith("/intern/zeltplaner"));
  // Der Bereich, in dem man gerade ist, steht immer da, auch wenn er sonst hinter „Alle Bereiche“ läge.
  const kurz = vorn(bereiche, wartet);
  const gezeigt = alle ? bereiche : bereiche.filter((b) => kurz.includes(b) || ist(b.pfad));
  return (
    <Leistenrahmen name="Bereiche" schmal={schmal} setSchmal={setSchmal}>
      <Eintrag icon={House} titel="Übersicht" ziel="/intern" hier={pathname === "/intern"} />
      {gezeigt.map((b) => (
        <Eintrag key={b.pfad} icon={b.icon} titel={b.titel} ziel={b.pfad} tour={tourVon(b)}
          wert={wartet[b.module ?? ""]} hier={ist(b.pfad)} />
      ))}
      {!passenAlle(bereiche) && <AlleBereiche alle={alle} setAlle={setVon ?? setEigenes} />}
      {hasPermission("admin.access") && (
        <Eintrag icon={Settings} titel="Verwaltung" ziel="/intern/verwaltung" tour="knopf-verwaltung" art="ab" hier={ist("/intern/verwaltung")} />
      )}
    </Leistenrahmen>
  );
}
