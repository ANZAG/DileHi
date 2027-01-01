import { useQueryClient } from "@tanstack/react-query";
import { ladeAbstimmungen, ladeThemen, wahlSchluessel } from "@/daten/wahlen";
import { useAuth } from "@/hooks/useAuth";
import { useModule } from "@/hooks/useModule";
import { useToast } from "@/hooks/use-toast";
import { moduleOn } from "@/lib/module";
import { bereiteVor, ENTLASTUNGEN, WAHLEN } from "@/neu/components/abstimmung/personen";
import { mitEntlastung, themaTitel } from "@/neu/components/versammlung/stand";

/**
 * Legt zu einer Jahreshaupt- oder Mitgliederversammlung die Entlastungen als
 * Entwurf bereit, auf Wunsch auch die Wahlen. Nur, wer Abstimmungen verwaltet,
 * löst das aus.
 *
 * Gibt es zur Versammlung schon Abstimmungen, kommen nur fehlende Wahlen dazu.
 */
export function useStandardabstimmungen() {
  const { user, hasPermission } = useAuth();
  const { data: module } = useModule();
  const { toast } = useToast();
  const qc = useQueryClient();

  return async (terminId: string, titel: string, beginn: string, mitWahlen = false): Promise<void> => {
    if (!user || !mitEntlastung(titel) || !hasPermission("elections.manage") || !moduleOn(module, "elections")) return;
    try {
      const thema = (await ladeThemen()).find((t) => t.event_id === terminId);
      const vorhanden = thema ? (await ladeAbstimmungen()).filter((a) => a.group_id === thema.id).map((a) => a.title) : [];
      const fehlende = [...(thema ? [] : ENTLASTUNGEN), ...(mitWahlen ? WAHLEN : [])].filter((a) => !vorhanden.includes(a.titel));
      if (!fehlende.length) return;
      await bereiteVor(fehlende, { themaId: thema?.id, themaTitel: themaTitel({ title: titel, start_date: beginn }), terminId, userId: user.id });
      await qc.invalidateQueries({ queryKey: wahlSchluessel.alle });
    } catch {
      // Die Veranstaltung steht; die Abstimmungen lassen sich unter „Versammlungen“ von Hand vorbereiten.
      toast({ title: "Abstimmungen nicht vorbereitet", description: "Du kannst sie unter „Versammlungen“ anlegen.", variant: "destructive" });
    }
  };
}
