import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { gibStimmenAb, wahlSchluessel, type Abstimmung } from "@/daten/wahlen";

/** Je Stimme eine Auswahl, dann einmal abgeben. Wer andere vertritt, stimmt für jeden einzeln ab. */
export function Stimmzettel({ wahl, fuer }: { wahl: Abstimmung; fuer: string[] }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [gewaehlt, setGewaehlt] = useState<Record<string, string>>({});
  const gib = useMutation({
    mutationFn: () => {
      const verteilung: Record<string, number> = {};
      Object.values(gewaehlt).forEach((k) => { verteilung[k] = (verteilung[k] ?? 0) + 1; });
      return gibStimmenAb(wahl.id, user!.id, verteilung);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: wahlSchluessel.alle }),
    meta: { fehler: "Nicht abgegeben" },
  });
  return (
    <div className="stimmzettel">
      {fuer.map((name) => (
        <div key={name} role="group" aria-label={name}>
          {fuer.length > 1 && <b>{name}</b>}
          {wahl.candidates.map((k) => <button key={k.id} type="button" aria-pressed={gewaehlt[name] === k.id} onClick={() => setGewaehlt({ ...gewaehlt, [name]: k.id })}>{k.name}</button>)}
        </div>
      ))}
      <button type="button" className="knopf" disabled={fuer.some((n) => !gewaehlt[n]) || gib.isPending} onClick={() => gib.mutate()}>{fuer.length > 1 ? "Stimmen abgeben" : "Stimme abgeben"}</button>
    </div>
  );
}
