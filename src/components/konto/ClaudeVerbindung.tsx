import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { claudeSchluessel, ladeVerbindungen, trenneVerbindung } from "@/daten/claude";
import { functionsUrl } from "@/lib/publicAddresses";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { datumDe } from "@/lib/datum";
import KopierKnopf from "@/components/KopierKnopf";

const ADRESSE = `${functionsUrl(import.meta.env.VITE_SUPABASE_URL ?? "")}/mcp`;

/**
 * Anleitung, Claude mit dem eigenen Konto zu verbinden, und die Liste der
 * bestehenden Verbindungen zum Trennen.
 */
export function ClaudeVerbindung() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: verbindungen = [] } = useQuery({
    queryKey: claudeSchluessel.verbindungen(),
    queryFn: ladeVerbindungen,
    // Ist der Anmeldeweg für Claude nicht eingeschaltet, bleibt die Liste leer.
    retry: false,
  });

  const trennen = useMutation({
    mutationFn: trenneVerbindung,
    onSuccess: () => {
      toast({ variant: "erfolg", title: "Verbindung getrennt" });
      queryClient.invalidateQueries({ queryKey: claudeSchluessel.verbindungen() });
    },
    meta: { fehler: "Nicht getrennt" },
  });

  return (
    <div className="p-6 rounded-lg border bg-card space-y-4">
      <h2 className="font-serif text-lg font-semibold">Mit Claude verbinden</h2>
      <p className="text-sm text-muted-foreground">
        Dann kannst du in Claude einfach sagen „Trag den Markt am 12. April ein“ oder „Schreib eine Ankündigung
        zur Versammlung“. Claude arbeitet mit deinen Rechten und kann nichts löschen oder veröffentlichen.
      </p>
      <ol className="list-decimal pl-5 text-sm space-y-1">
        <li>In Claude unter Einstellungen → Connectors „Eigenen Connector hinzufügen“ wählen.</li>
        <li>Diese Adresse eintragen:</li>
      </ol>
      <div className="flex gap-2">
        <Input readOnly value={ADRESSE} aria-label="Adresse für Claude" onFocus={(e) => e.target.select()} />
        <KopierKnopf text={ADRESSE} label="Adresse kopieren" className="shrink-0" />
      </div>
      <p className="text-sm text-muted-foreground">
        Beim ersten Mal meldest du dich hier an und erlaubst die Verbindung.
      </p>

      {verbindungen.length > 0 && (
        <ul className="divide-y border-t pt-2">
          {verbindungen.map((v) => (
            <li key={v.client.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="text-sm">
                {v.client.name || "Anwendung"}
                <span className="block text-xs text-muted-foreground">
                  verbunden seit {datumDe(v.granted_at)}
                </span>
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={trennen.isPending}
                onClick={() => trennen.mutate(v.client.id)}
              >
                Trennen
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
