import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { mitgliedSchluessel, speichereBeitragssatz } from "@/daten/mitglieder";
import { useAuth } from "@/hooks/useAuth";
import { useBeitragsstufenStatus } from "@/hooks/useBeitragsstufen";
import { useToast } from "@/hooks/use-toast";
import type { Tables } from "@/integrations/supabase/types";
import { stufenFuerJahr } from "@/lib/beitragsstufen";
import { euroKurz, zahlAus } from "@/lib/geld";

function Satz({ jahr, art, name, satz, aenderbar }: { jahr: number; art: string; name: string; satz: number | null; aenderbar: boolean }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [eingabe, setEingabe] = useState<string | null>(null);
  const betrag = zahlAus(eingabe ?? "");
  const speichere = useMutation({
    mutationFn: () => speichereBeitragssatz({ jahr, mitgliedsart: art, betrag, userId: user!.id }),
    onSuccess: () => {
      setEingabe(null);
      toast({ variant: "erfolg", title: "Beitragssatz gespeichert" });
      return qc.invalidateQueries({ queryKey: mitgliedSchluessel.beitragssaetze() });
    },
    meta: { fehler: "Nicht gespeichert" },
  });

  if (eingabe !== null) return (
    <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (betrag >= 0) speichere.mutate(); }}>
      <Input autoFocus inputMode="decimal" value={eingabe} onChange={(e) => setEingabe(e.target.value)} aria-label={`Beitragssatz ${jahr}, ${name}, in Euro`} className="w-20 h-9" />
      <Button type="submit" size="sm" aria-label="Beitragssatz speichern" disabled={!(betrag >= 0) || speichere.isPending}><Check size={16} /></Button>
      <Button type="button" size="sm" variant="ghost" aria-label="Abbrechen" onClick={() => setEingabe(null)}><X size={16} /></Button>
    </form>
  );
  return (
    <span className="flex items-center gap-1">
      <b className="font-semibold">{satz === null ? "noch offen" : euroKurz(satz)}</b>
      {aenderbar && (
        <Button size="sm" variant="ghost" aria-label={`Beitragssatz ${jahr}, ${name}, bearbeiten`} onClick={() => setEingabe(satz === null ? "" : String(satz).replace(".", ","))}>
          <Pencil size={16} />
        </Button>
      )}
    </span>
  );
}

/** Was jede Mitgliedsart in einem Jahr zahlt. Ändern lässt sich nur das laufende Jahr. */
export function Beitragssaetze({ jahr, saetze }: { jahr: number; saetze: Tables<"contribution_rates">[] }) {
  const { data: stufen = [] } = useBeitragsstufenStatus();
  const satzVon = (art: string) => {
    const satz = saetze.find((s) => s.year === jahr && (s.category ?? "aktiv") === art);
    return satz ? Number(satz.amount) : null;
  };
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
      {stufenFuerJahr(stufen, jahr, (art) => satzVon(art) !== null).map((stufe) => (
        <span key={stufe.key} className="flex items-center gap-2">
          {stufe.label}
          <Satz key={jahr} jahr={jahr} art={stufe.key} name={stufe.label} satz={satzVon(stufe.key)} aenderbar={jahr === new Date().getFullYear()} />
        </span>
      ))}
    </div>
  );
}
