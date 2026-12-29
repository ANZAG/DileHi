import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

/**
 * Ungespeicherte Änderungen an den Zeilen einer Liste, je Zeile für sich.
 *
 * `wert` zeigt den Entwurf, solange es einen gibt, sonst den gespeicherten Stand.
 *
 * @param sichern Schreibt die Änderung einer Zeile.
 * @param danach  Holt die Liste neu.
 */
export function useEntwuerfe<T extends { id: string }>(
  sichern: (id: string, aenderung: Partial<T>) => Promise<unknown>, danach: () => unknown,
) {
  const { toast } = useToast();
  const [entwuerfe, setEntwuerfe] = useState<Record<string, Partial<T>>>({});

  const speichern = useMutation({
    mutationFn: (id: string) => sichern(id, entwuerfe[id] ?? {}),
    onSuccess: (_, id) => {
      setEntwuerfe((alle) => Object.fromEntries(Object.entries(alle).filter(([zeile]) => zeile !== id)));
      danach();
      toast({ variant: "erfolg", title: "Gespeichert" });
    },
    meta: { fehler: "Nicht gespeichert" },
  });

  return {
    geaendert: (id: string) => id in entwuerfe,
    wert: <K extends keyof T>(zeile: T, feld: K): T[K] => {
      const entwurf = entwuerfe[zeile.id];
      return entwurf && feld in entwurf ? (entwurf[feld] as T[K]) : zeile[feld];
    },
    setze: (id: string, neu: Partial<T>) => setEntwuerfe((alle) => ({ ...alle, [id]: { ...alle[id], ...neu } })),
    speichern: (id: string) => speichern.mutate(id),
    speichert: speichern.isPending,
  };
}
