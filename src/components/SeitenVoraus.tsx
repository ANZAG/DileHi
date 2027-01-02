import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useModule } from "@/hooks/useModule";
import { moduleOn } from "@/lib/module";
import { ladeVoraus, type Vorladbar } from "@/lib/nachladen";

/** Eine Seite des Mitgliederbereichs, die vorab geholt wird. */
export interface VorabSeite {
  seite: Vorladbar;
  /** Modul, zu dem die Seite gehört; ist es abgeschaltet, bleibt sie liegen. */
  modul?: string;
}

/**
 * Holt die Hauptseiten des Mitgliederbereichs, sobald jemand angemeldet darin
 * steht. Der erste Klick auf einen Bereich wartet dann nicht auf das Netz.
 *
 * Nur im Mitgliederbereich: Besucher der öffentlichen Seiten brauchen diese
 * Programmteile nie.
 */
export default function SeitenVoraus({ seiten }: { seiten: VorabSeite[] }) {
  const { user } = useAuth();
  const { data: module, isLoading } = useModule();
  const imBereich = useLocation().pathname.startsWith("/intern");
  const bereit = Boolean(user) && imBereich && !isLoading;

  useEffect(() => {
    if (!bereit) return;
    return ladeVoraus(seiten.filter((s) => !s.modul || moduleOn(module, s.modul)).map((s) => s.seite));
  }, [bereit, module, seiten]);

  return null;
}
