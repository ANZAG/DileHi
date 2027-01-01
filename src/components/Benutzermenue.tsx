import { Link } from "react-router-dom";
import { useState } from "react";
import { LogOut, UserRound } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/hooks/useAuth";
import { useSprache } from "@/hooks/useSprache";
import { wechsleAnsicht } from "@/lib/neueAnsicht";
import Sprachwahl from "@/components/Sprachwahl";

const EINTRAG = "flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-left hover:bg-muted focus-visible:bg-muted outline-none";

/**
 * Kleines Menü neben der Glocke: Sprache, Profil, Zugangsdaten, Abmelden.
 * Die Sprache steht nur dort, wo es etwas zu wählen gibt; im
 * Mitgliederbereich entfällt die Zeile samt Trennlinie.
 *
 * Abmelden muss von jeder Seite aus erreichbar sein – auf einem geteilten
 * Rechner geht sonst jemand aus dem Forum weg und bleibt angemeldet.
 */
export default function Benutzermenue() {
  const { user, signOut, hasPermission } = useAuth();
  const { t } = useSprache();
  const [offen, setOffen] = useState(false);
  if (!user) return null;

  return (
    <Popover open={offen} onOpenChange={setOffen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t.benutzermenue}
          className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <UserRound size={18} aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-1">
        <Sprachwahl art="zeile" className="mb-1 flex-wrap border-b px-1 pb-1" nachWahl={() => setOffen(false)} />
        <nav aria-label={t.benutzermenue} className="flex flex-col">
          <Link to="/intern/profil" className={EINTRAG} onClick={() => setOffen(false)}>{t.meinProfil}</Link>
          <Link to="/intern/konto" className={EINTRAG} onClick={() => setOffen(false)}>{t.zugangsdaten}</Link>
          {hasPermission("admin.access") && (
            <button type="button" className={EINTRAG} onClick={wechsleAnsicht}>Neue Ansicht ausprobieren</button>
          )}
          <div className="my-1 border-t" />
          <button type="button" className={EINTRAG} onClick={() => { setOffen(false); void signOut(); }}>
            <LogOut size={16} aria-hidden="true" /> {t.abmelden}
          </button>
        </nav>
      </PopoverContent>
    </Popover>
  );
}
