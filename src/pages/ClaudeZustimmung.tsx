import { useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { claudeSchluessel, entscheideAnfrage, ladeAnfrage } from "@/daten/claude";
import { useAuth } from "@/hooks/useAuth";
import { useBranding } from "@/hooks/useBranding";
import { Button } from "@/components/ui/button";
import SEO from "@/components/SEO";
import { fehlermeldung } from "@/lib/fehlermeldung";
import { istBekannteAnwendung } from "@/lib/anwendungsAdresse";

/** Was der Claude-Zugang kann – dieselben Werkzeuge wie in supabase/functions/mcp/werkzeuge.ts. */
const KANN = [
  "Termine ansehen und neue für Mitglieder eintragen",
  "Ankündigungen auf die Pinnwand stellen, wenn du das darfst",
  "Abstimmungen als Entwurf anlegen, wenn du das darfst (abstimmen und starten nicht)",
  "Seiten der Website lesen und als Entwurf ändern, wenn du das darfst",
  "In der Wissensbibliothek nachschlagen und eigene Themen als Entwurf schreiben (fremde ändert sie nicht)",
];

/**
 * Zustimmung, wenn sich Claude (oder eine andere Anwendung) mit dem Konto
 * eines Mitglieds verbinden will. Hierher leitet der OAuth-Server von
 * Supabase; wer nicht angemeldet ist, meldet sich erst an und kommt zurück.
 */
export default function ClaudeZustimmung() {
  const [suche] = useSearchParams();
  const kennung = suche.get("authorization_id") ?? "";
  const { user, loading } = useAuth();
  const { org_short_name } = useBranding();
  const [beschaeftigt, setBeschaeftigt] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);

  const { data: anfrage, error: ladefehler, isLoading } = useQuery({
    queryKey: claudeSchluessel.anfrage(kennung),
    queryFn: async () => {
      const data = await ladeAnfrage(kennung);
      // Schon einmal zugestimmt: Supabase schickt gleich zurück.
      if (!("authorization_id" in data)) {
        window.location.href = data.redirect_url;
        return null;
      }
      return data;
    },
    enabled: Boolean(user && kennung),
    retry: false,
  });

  const entscheiden = async (erlauben: boolean) => {
    setBeschaeftigt(true);
    setFehler(null);
    try {
      window.location.href = await entscheideAnfrage(kennung, erlauben);
    } catch (err) {
      setFehler(fehlermeldung(err));
      setBeschaeftigt(false);
    }
  };

  const kopf = (
    <SEO
      title={`Verbindung erlauben – ${org_short_name}`}
      description="Hier erlaubt ein Mitglied einer Anwendung wie Claude, in seinem Namen zu arbeiten."
      noindex
    />
  );
  const rahmen = (inhalt: React.ReactNode) => (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-12">
      {kopf}
      <div className="w-full max-w-md rounded-lg border bg-card p-6 space-y-4">{inhalt}</div>
    </div>
  );

  if (loading) return rahmen(<Loader2 className="mx-auto animate-spin text-primary" />);
  if (!user) {
    const hier = `${window.location.pathname}${window.location.search}`;
    return <Navigate to={`/login?weiter=${encodeURIComponent(hier)}`} replace />;
  }
  if (!kennung) return rahmen(<p className="text-sm text-muted-foreground">Dieser Link ist unvollständig. Starte die Verbindung bitte noch einmal in Claude.</p>);
  if (isLoading || anfrage === null) return rahmen(<Loader2 className="mx-auto animate-spin text-primary" />);
  if (ladefehler || !anfrage) {
    return rahmen(
      <p className="text-sm text-muted-foreground">
        Diese Anfrage ist abgelaufen oder ungültig. Starte die Verbindung bitte noch einmal in Claude.
      </p>,
    );
  }

  if (!istBekannteAnwendung(anfrage.redirect_uri)) {
    return rahmen(
      <>
        <h1 className="font-serif text-xl font-semibold">Diese Anwendung kann sich nicht verbinden</h1>
        <p className="text-sm text-muted-foreground break-words">
          Sie heißt „{anfrage.client.name}“, leitet aber nach {anfrage.redirect_uri} weiter. Verbinden lässt sich hier nur Claude.
          Hast du die Verbindung nicht selbst gestartet, hat dir jemand diesen Link untergeschoben.
        </p>
        {fehler && <p className="text-sm text-destructive">{fehler}</p>}
        <div className="flex justify-end pt-2">
          <Button disabled={beschaeftigt} onClick={() => entscheiden(false)}>Ablehnen</Button>
        </div>
      </>,
    );
  }

  return rahmen(
    <>
      <h1 className="font-serif text-xl font-semibold">{anfrage.client.name || "Eine Anwendung"} möchte sich mit deinem Konto verbinden</h1>
      <p className="text-sm text-muted-foreground">
        Angemeldet als {anfrage.user.email}. Erlaubst du es, kann sie in deinem Namen und mit deinen Rechten:
      </p>
      <ul className="list-disc pl-5 text-sm space-y-1">
        {KANN.map((k) => <li key={k}>{k}</li>)}
      </ul>
      <p className="text-sm text-muted-foreground">
        Löschen und Veröffentlichen kann sie nicht. Trennen kannst du die Verbindung jederzeit unter „Zugangsdaten“.
      </p>
      {fehler && <p className="text-sm text-destructive">{fehler}</p>}
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="ghost" disabled={beschaeftigt} onClick={() => entscheiden(false)}>Ablehnen</Button>
        <Button disabled={beschaeftigt} onClick={() => entscheiden(true)}>Erlauben</Button>
      </div>
    </>,
  );
}
