import { useState } from "react";
import { useToast } from "@/hooks/use-toast";

/**
 * Legt Text in die Zwischenablage und sagt, ob es geklappt hat.
 *
 * @returns `kopiert` ist für anderthalb Sekunden der zuletzt kopierte Text.
 */
export function useKopieren() {
  const { toast } = useToast();
  const [kopiert, setKopiert] = useState<string | null>(null);

  const kopiere = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Ohne gesicherte Verbindung gibt der Browser die Zwischenablage nicht frei.
      toast({
        title: "Nicht kopiert",
        description: "Der Browser gibt die Zwischenablage nicht frei. Bitte den Text von Hand markieren.",
        variant: "destructive",
      });
      return;
    }
    setKopiert(text);
    window.setTimeout(() => setKopiert((jetzt) => (jetzt === text ? null : jetzt)), 1500);
  };

  return { kopiert, kopiere };
}
