import { Link } from "react-router-dom";
import { useState } from "react";
import { LogOut, UserRound } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/hooks/useAuth";
import { useModule } from "@/hooks/useModule";
import { useSprache } from "@/hooks/useSprache";
import { moduleOn } from "@/lib/module";
import { NEUE_ANSICHT, wechsleAnsicht } from "@/lib/neueAnsicht";
import Sprachwahl from "@/components/Sprachwahl";

const EINTRAG = "flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-left hover:bg-muted focus-visible:bg-muted outline-none";

/**
 * Kleines Menü neben der Glocke: Sprache, Profil, Beitrag, Zugangsdaten, Abmelden.
 * Es steht auf den öffentlichen Seiten und in der bisherigen Ansicht des
 * Mitgliederbereichs; die neue hat ihr eigenes.
 *
 * Die Sprache steht nur dort, wo es etwas zu wählen gibt; im
 * Mitgliederbereich entfällt die Zeile samt Trennlinie.
 *
 * Abmelden muss von jeder Seite aus erreichbar sein – auf einem geteilten
 * Rechner geht sonst jemand aus dem Forum weg und bleibt angemeldet.
 */
export default function Benutzermenue() {
  const { user, signOut } = useAuth();
  const { data: module } = useModule();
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
          {/* In der bisherigen Ansicht hat der Beitrag eine eigene Kachel. */}
          {NEUE_ANSICHT && moduleOn(module, "contributions") && (
            <Link to="/intern/beitraege" className={EINTRAG} onClick={() => setOffen(false)}>{t.meinBeitrag}</Link>
          )}
          <Link to="/intern/konto" className={EINTRAG} onClick={() => setOffen(false)}>{t.zugangsdaten}</Link>
          {!NEUE_ANSICHT && <button type="button" className={EINTRAG} onClick={wechsleAnsicht}>Zur neuen Ansicht</button>}
          <div className="my-1 border-t" />
          <button type="button" className={EINTRAG} onClick={() => { setOffen(false); void signOut(); }}>
            <LogOut size={16} aria-hidden="true" /> {t.abmelden}
          </button>
        </nav>
      </PopoverContent>
    </Popover>
  );
}
