import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { toast } from "@/hooks/use-toast";
import { fehlermeldung } from "@/lib/fehlermeldung";

declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: {
      /** Überschrift der Meldung, wenn die Änderung scheitert, etwa „Nicht gespeichert“. */
      fehler?: string;
    };
    queryMeta: {
      /** Die Stelle zeigt einen Ladefehler selbst an. */
      zeigtFehlerSelbst?: true;
    };
  }
}

/** So lange bleibt es nach einer Lademeldung bei der einen: Ohne Netz scheitern alle Abfragen einer Seite zugleich. */
const RUHE_MS = 15_000;

/**
 * Der Zwischenspeicher für alles, was aus der Datenbank kommt.
 *
 * Meldet zentral, was schiefging, damit keine Stelle es vergisst:
 *
 * - Eine gescheiterte Änderung mit der Überschrift aus `meta.fehler`. Wer
 *   einen eigenen `onError` hat und kein `meta.fehler`, meldet selbst.
 * - Im Mitgliederbereich eine gescheiterte Abfrage, denn ihre Liste sähe
 *   sonst nur leer aus. Besucher der Website sehen dafür keine Meldung.
 */
export function neuerAbfrageClient(): QueryClient {
  let ruheBis = 0;
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 1000 * 60 * 2,
        refetchOnWindowFocus: false,
        retry: 1,
      },
    },
    mutationCache: new MutationCache({
      onError: (fehler, _eingabe, _kontext, mutation) => {
        const titel = mutation.meta?.fehler;
        if (!titel && mutation.options.onError) return;
        toast({ title: titel ?? "Das hat nicht geklappt", description: fehlermeldung(fehler), variant: "destructive" });
      },
    }),
    queryCache: new QueryCache({
      onError: (fehler, abfrage) => {
        console.error("Nicht geladen:", abfrage.queryKey, fehler);
        const jetzt = Date.now();
        if (abfrage.meta?.zeigtFehlerSelbst || !window.location.pathname.startsWith("/intern") || jetzt < ruheBis) return;
        ruheBis = jetzt + RUHE_MS;
        toast({
          title: "Nicht alles geladen",
          description: "Was hier leer aussieht, muss es nicht sein. Bitte lade die Seite neu.",
          variant: "destructive",
        });
      },
    }),
  });
}
