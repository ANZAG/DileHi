import { useEffect, useState } from "react";
import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { speichereFelder, type Feldtabelle } from "@/daten/felder";
import { useToast } from "@/hooks/use-toast";
import type { FormField } from "@/lib/formularfelder";
import { sitzungsmerker } from "@/lib/merker";

interface Angaben<T> {
  tabelle: Feldtabelle;
  /** Die Abfrage, die nach dem Speichern neu lädt. */
  schluessel: QueryKey;
  gespeichert: T[];
  /** Letzte Stelle davor, wenn in der Tabelle andere Zeilen vorangehen. */
  ab?: number;
}

/**
 * Der Entwurf eines Baukastens, bis er gespeichert ist.
 *
 * Er überlebt einen Bereichswechsel in der Verwaltung: Die Bereiche sind
 * Knöpfe, keine Links, und bauen die Ansicht ab – ohne den Sitzungsspeicher
 * wäre die Arbeit dann weg.
 */
export function useFeldEntwurf<T extends FormField>({ tabelle, schluessel, gespeichert, ab }: Angaben<T>) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const merkname = `ding.${tabelle}.entwurf`;

  const [gemerkt] = useState(() => sitzungsmerker.liesJson<T[]>(merkname));
  const [felder, setFelder] = useState<T[]>(gemerkt ?? []);
  const [geaendert, setGeaendert] = useState(!!gemerkt);

  useEffect(() => {
    if (!geaendert) setFelder(gespeichert);
  }, [gespeichert, geaendert]);

  useEffect(() => {
    sitzungsmerker.setze(merkname, geaendert ? JSON.stringify(felder) : null);
  }, [merkname, felder, geaendert]);

  const speichern = useMutation({
    mutationFn: () => speichereFelder(tabelle, gespeichert.map((f) => f.id), felder, { ab }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: schluessel });
      setGeaendert(false);
      toast({ variant: "erfolg", title: "Gespeichert" });
    },
    meta: { fehler: "Nicht gespeichert" },
  });

  return {
    felder,
    geaendert,
    aendern: (neue: FormField[]) => {
      setFelder(neue as T[]);
      setGeaendert(true);
    },
    verwerfen: () => setGeaendert(false),
    speichern: () => speichern.mutate(),
    speichert: speichern.isPending,
  };
}
