import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { ladeRechtekatalog, rollenSchluessel } from "@/daten/rollen";
import { rechtLesbar } from "@/lib/seitenpfad";

/**
 * Die Namen von Rechten, wie sie die Rollenverwaltung zeigt.
 *
 * Fehlt der Katalog – noch nicht geladen oder nicht lesbar –, steht der
 * Schlüssel in lesbarer Form da; die Auskunft soll nie an einem Ladefehler
 * scheitern.
 */
function useRechtenamen(schluessel: string[]): string[] {
  const { data: katalog = [] } = useQuery({
    queryKey: rollenSchluessel.rechtekatalog(),
    queryFn: ladeRechtekatalog,
    staleTime: 10 * 60_000,
  });
  return schluessel.map((s) => katalog.find((k) => k.key === s)?.label ?? rechtLesbar(s));
}

/** „A“, „A“ oder „B“, „A“, „B“ oder „C“. */
function aufzaehlen(namen: string[]): string {
  const zitiert = namen.map((n) => `„${n}“`);
  if (zitiert.length <= 1) return zitiert[0] ?? "";
  return `${zitiert.slice(0, -1).join(", ")} oder ${zitiert[zitiert.length - 1]}`;
}

/**
 * Sagt, welches Recht für einen Bereich fehlt und an wen man sich wendet –
 * statt stumm umzuleiten oder eine leere Seite zu zeigen, die aussieht, als
 * gäbe es nichts.
 */
export function FehlendesRecht({ recht, titel = "Kein Zugang" }: {
  /** Schlüssel des Rechts; bei mehreren genügt eines davon. */
  recht: string | string[];
  titel?: React.ReactNode;
}) {
  const namen = useRechtenamen(Array.isArray(recht) ? recht : [recht]);
  return (
    <div className="max-w-lg rounded-lg border bg-card p-6">
      <Lock size={20} className="mb-3 text-muted-foreground" aria-hidden />
      <h1 className="font-serif text-2xl font-bold mb-2 break-words">{titel}</h1>
      <p className="text-muted-foreground">
        Für diesen Bereich fehlt dir das Recht {aufzaehlen(namen)}. Wende dich an den Vorstand.
      </p>
      <Link to="/intern" className="mt-4 inline-block text-sm text-primary hover:underline">
        Zum Mitgliederbereich
      </Link>
    </div>
  );
}
