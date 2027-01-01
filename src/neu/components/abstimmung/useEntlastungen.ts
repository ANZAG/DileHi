import { useQueryClient } from "@tanstack/react-query";
import { wahlSchluessel } from "@/daten/wahlen";
import { useAuth } from "@/hooks/useAuth";
import { useModule } from "@/hooks/useModule";
import { useToast } from "@/hooks/use-toast";
import { moduleOn } from "@/lib/module";
import { bereiteVor, ENTLASTUNGEN } from "@/neu/components/abstimmung/personen";
import { themaTitel } from "@/neu/components/versammlung/stand";

/** In diesen Versammlungen stehen die Entlastungen immer an. */
const MIT_ENTLASTUNG = /(mitglieder|haupt)versammlung/i;

/**
 * Legt zu einer neuen Jahreshaupt- oder Mitgliederversammlung die Entlastungen
 * als Entwurf bereit. Nur, wer Abstimmungen verwaltet, löst das aus.
 */
export function useEntlastungen() {
  const { user, hasPermission } = useAuth();
  const { data: module } = useModule();
  const { toast } = useToast();
  const qc = useQueryClient();

  return async (terminId: string, titel: string, beginn: string): Promise<void> => {
    if (!user || !MIT_ENTLASTUNG.test(titel) || !hasPermission("elections.manage") || !moduleOn(module, "elections")) return;
    try {
      await bereiteVor(ENTLASTUNGEN, { themaTitel: themaTitel({ title: titel, start_date: beginn }), terminId, userId: user.id });
      await qc.invalidateQueries({ queryKey: wahlSchluessel.alle });
    } catch {
      // Die Veranstaltung steht; die Entlastungen lassen sich unter „Versammlungen“ von Hand vorbereiten.
      toast({ title: "Entlastungen nicht vorbereitet", description: "Du kannst sie unter „Versammlungen“ anlegen.", variant: "destructive" });
    }
  };
}
