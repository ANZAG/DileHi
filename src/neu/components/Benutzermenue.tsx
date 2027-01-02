import { Link } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { LogOut, UserRound } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/hooks/useAuth";
import { useModule } from "@/hooks/useModule";
import { useSprache } from "@/hooks/useSprache";
import { moduleOn } from "@/lib/module";
import { wechsleAnsicht } from "@/lib/neueAnsicht";
import { useOffeneBeitraege } from "@/neu/hooks/useBereiche";

const EINTRAG = "flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-left hover:bg-muted focus-visible:bg-muted outline-none";

/** Worauf die Einführung zeigt, wenn sie den Beitrag erklärt. Er ist erst im offenen Menü zu sehen. */
const ANKER_BEITRAG = "menue-beitrag";

/**
 * Kleines Menü neben der Glocke: Profil, Beitrag, Zugangsdaten, Abmelden.
 *
 * Abmelden muss von jeder Seite aus erreichbar sein – auf einem geteilten
 * Rechner geht sonst jemand aus dem Forum weg und bleibt angemeldet.
 */
export default function Benutzermenue() {
  const { user, signOut } = useAuth();
  const { t } = useSprache();
  const [offen, setOffen] = useState(false);
  const { data: module } = useModule();
  const beitraege = useOffeneBeitraege();

  // Solange die Einführung auf einen Eintrag zeigt, hält sie das Menü offen;
  // die Tastatur bleibt dabei in ihrer Karte.
  const gezeigt = useRef(false);
  useEffect(() => {
    const hoeren = (e: Event) => {
      const an = (e as CustomEvent<{ anker?: string | null }>).detail?.anker === ANKER_BEITRAG;
      if (an === gezeigt.current) return;
      gezeigt.current = an;
      setOffen(an);
    };
    window.addEventListener("tour-anker", hoeren);
    return () => window.removeEventListener("tour-anker", hoeren);
  }, []);
  const ausserInEinfuehrung = (e: Event) => { if (gezeigt.current) e.preventDefault(); };
  if (!user) return null;

  return (
    <Popover open={offen} onOpenChange={setOffen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={beitraege > 0 ? `${t.benutzermenue}, Beitrag offen` : t.benutzermenue}
          data-tour="knopf-profil"
          className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          {/* Die Figur füllt ihr Bildfeld weniger aus als die Glocke daneben (20 px); so sind beide gleich hoch. */}
          <UserRound size={22} strokeWidth={1.8} aria-hidden="true" />
          {beitraege > 0 && <span className="anstehend">{beitraege}<span className="sr-only"> {beitraege === 1 ? "Beitrag" : "Beiträge"} offen</span></span>}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-1" onOpenAutoFocus={ausserInEinfuehrung} onInteractOutside={ausserInEinfuehrung}>
        <nav aria-label={t.benutzermenue} className="flex flex-col">
          <Link to="/intern/profil" className={EINTRAG} onClick={() => setOffen(false)}>{t.meinProfil}</Link>
          {moduleOn(module, "contributions") && (
            <Link to="/intern/beitraege" data-tour={ANKER_BEITRAG} className={EINTRAG} onClick={() => setOffen(false)}>{t.meinBeitrag}{beitraege > 0 && <small>offen</small>}</Link>
          )}
          <Link to="/intern/konto" className={EINTRAG} onClick={() => setOffen(false)}>{t.zugangsdaten}</Link>
          <button type="button" className={EINTRAG} onClick={wechsleAnsicht}>Zur bisherigen Ansicht</button>
          <div className="my-1 border-t" />
          <button type="button" className={EINTRAG} onClick={() => { setOffen(false); void signOut(); }}>
            <LogOut size={16} aria-hidden="true" /> {t.abmelden}
          </button>
        </nav>
      </PopoverContent>
    </Popover>
  );
}
