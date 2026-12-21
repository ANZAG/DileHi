import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { Copy } from "lucide-react";
import { claudeSchluessel, ladeVerbindungen, trenneVerbindung } from "@/daten/claude";
import { functionsUrl } from "@/lib/publicAddresses";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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
    onError: (err: Error) => toast({ title: "Nicht getrennt", description: err.message, variant: "destructive" }),
  });

  const kopieren = async () => {
    await navigator.clipboard?.writeText(ADRESSE);
    toast({ variant: "erfolg", title: "Adresse kopiert" });
  };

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
        <Button variant="outline" size="icon" onClick={kopieren} aria-label="Adresse kopieren">
          <Copy size={15} />
        </Button>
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
                  verbunden seit {format(parseISO(v.granted_at), "dd.MM.yyyy")}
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
