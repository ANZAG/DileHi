import { useCallback } from "react";
import { ladeKurzadresse, type Ablage } from "@/daten/ablage";
import { useToast } from "@/hooks/use-toast";
import { fehlermeldung } from "@/lib/fehlermeldung";

/**
 * Öffnet eine nicht öffentliche Datei in einem neuen Tab.
 *
 * Der Tab entsteht noch im Klick und bekommt seine Adresse erst danach: Safari
 * verwirft Fenster, die nach dem Warten auf den Server aufgehen.
 */
export function useDateiOeffnen() {
  const { toast } = useToast();
  return useCallback(async (ablage: Ablage, pfad: string) => {
    const tab = window.open("", "_blank");
    try {
      const adresse = await ladeKurzadresse(ablage, pfad);
      if (!tab) {
        window.location.assign(adresse);
        return;
      }
      tab.opener = null;
      tab.location.replace(adresse);
    } catch (fehler) {
      tab?.close();
      toast({ title: "Die Datei ließ sich nicht öffnen", description: fehlermeldung(fehler), variant: "destructive" });
    }
  }, [toast]);
}
