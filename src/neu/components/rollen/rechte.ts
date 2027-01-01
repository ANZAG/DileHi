import { useQuery } from "@tanstack/react-query";
import { ladeRechtekatalog, ladeRollenrechte, rollenSchluessel } from "@/daten/rollen";

export type Recht = Awaited<ReturnType<typeof ladeRechtekatalog>>[number];

/**
 * Die Rechte nach Bereichen und wer sie hat.
 *
 * Die Bereiche stehen in der Datenbank mal groß, mal klein geschrieben; hier
 * gilt beides als derselbe.
 */
export function useRechte() {
  const { data: katalog = [], isLoading: k } = useQuery({ queryKey: rollenSchluessel.rechtekatalog(), queryFn: ladeRechtekatalog });
  const { data: vergeben = [], isLoading: v } = useQuery({ queryKey: rollenSchluessel.rechte(), queryFn: ladeRollenrechte });
  const bereiche = new Map<string, Recht[]>();
  for (const r of katalog) {
    const name = r.category.charAt(0).toUpperCase() + r.category.slice(1);
    bereiche.set(name, [...(bereiche.get(name) ?? []), r]);
  }
  const hat = new Set(vergeben.filter((r) => r.granted).map((r) => `${r.role}:${r.permission}`));
  return {
    laedt: k || v,
    anzahl: katalog.length,
    bereiche: [...bereiche].map(([name, rechte]) => ({ name, rechte })),
    darf: (rolle: string, recht: string) => hat.has(`${rolle}:${recht}`),
  };
}
