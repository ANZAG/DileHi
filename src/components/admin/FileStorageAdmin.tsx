import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useDateiablageVerbindung } from "@/daten/einstellungen";
import {
  auftragAnstossen, ladeQuellenInSupabase, ladeQuellenOhneSharePointDatei, quellenSchluessel
} from "@/daten/quellen";
import { useToast } from "@/hooks/use-toast";
import { useKategorien } from "@/hooks/useKategorien";
import { invokeFunction } from "@/lib/functionError";


/**
 * Der Eingangskorb der Dateiablage.
 *
 * Wohin die Dateien gehen, wird im Erscheinungsbild eingestellt
 * (DateiablageWahl.tsx). Hier: Dateien aus SharePoint zuordnen und vorhandene
 * aus Supabase hinübertragen. Ohne SharePoint ist die Kachel ausgeblendet; wer
 * trotzdem hier landet, erfährt, wo man umstellt.
 */
export default function FileStorageAdmin() {
  const { data: settings, isLoading } = useDateiablageVerbindung();

  if (isLoading) {
    return <p className="py-8 text-center text-sm text-muted-foreground">Lade …</p>;
  }

  if (settings?.file_storage !== "sharepoint") {
    return (
      <p className="text-sm text-muted-foreground">
        Die Dateien der Quellensammlung liegen im eingebauten Speicher. Den Eingangskorb gibt es nur mit SharePoint –
        umstellen lässt sich das unter Allgemeine Einstellungen → Erscheinungsbild → Dateiablage.
      </p>
    );
  }

  return (
    <div className="space-y-8">
      <Posteingang />
      <Verschieben />
    </div>
  );
}

interface Ergebnis {
  verschoben: number;
  fehlt: number;
  fehler: string[];
}

/**
 * Was schon im Supabase-Speicher liegt, nach SharePoint tragen.
 *
 * Eine Datei nach der anderen: Die Edge Function lädt sie aus dem Speicher
 * und legt sie in SharePoint ab, danach erst wird sie im Speicher gelöscht.
 * Bricht der Vorgang ab, lässt er sich einfach neu starten – was schon
 * drüben ist, wird übersprungen.
 */
function Verschieben() {
  const queryClient = useQueryClient();
  const { data: offen = [], refetch } = useQuery({
    queryKey: quellenSchluessel.inSupabase(),
    queryFn: ladeQuellenInSupabase,
  });

  const [laeuft, setLaeuft] = useState(false);
  const [erledigt, setErledigt] = useState(0);
  const [ergebnis, setErgebnis] = useState<Ergebnis | null>(null);

  const starten = async () => {
    setLaeuft(true);
    setErledigt(0);
    const e: Ergebnis = { verschoben: 0, fehlt: 0, fehler: [] };
    for (const [i, s] of offen.entries()) {
      try {
        const r = await invokeFunction<{ ergebnis: string }>("sharepoint-files", { body: { action: "move", sourceId: s.id } });
        if (r.ergebnis === "fehlt") e.fehlt++;
        else e.verschoben++;
      } catch (err) {
        e.fehler.push(`${s.title}: ${(err as Error).message}`);
      }
      setErledigt(i + 1);
    }
    setErgebnis(e);
    setLaeuft(false);
    refetch();
    queryClient.invalidateQueries({ queryKey: quellenSchluessel.quellen() });
  };

  return (
    <div className="space-y-3 border-t pt-6">
      <h3 className="font-medium">Vorhandene Dateien verschieben</h3>
      <p className="text-sm text-muted-foreground">
        {offen.length === 0
          ? "Alle Dateien der Quellensammlung liegen in SharePoint."
          : `${offen.length} Datei${offen.length === 1 ? " liegt" : "en liegen"} noch im eingebauten Speicher.`}
      </p>
      {offen.length > 0 && (
        <Button variant="outline" onClick={starten} disabled={laeuft}>
          {laeuft && <Loader2 size={15} className="mr-1 animate-spin" />} Nach SharePoint verschieben
        </Button>
      )}
      {laeuft && (
        <div className="space-y-1">
          <Progress value={(erledigt / Math.max(offen.length, 1)) * 100} className="h-1.5" />
          <p className="text-xs text-muted-foreground">{erledigt} von {offen.length}</p>
        </div>
      )}
      {ergebnis && (
        <div className="text-sm space-y-1">
          <p>{ergebnis.verschoben} verschoben.</p>
          {ergebnis.fehlt > 0 && (
            <p className="text-zustand-warnung">
              {ergebnis.fehlt} Datei{ergebnis.fehlt === 1 ? "" : "en"} waren im Speicher nicht zu finden. Die Quellen
              stehen in der Quellensammlung mit „Die Datei fehlt“ – dort lässt sich die Datei nachreichen.
            </p>
          )}
          {ergebnis.fehler.map((f) => <p key={f} className="text-destructive break-words">{f}</p>)}
        </div>
      )}
    </div>
  );
}

interface Eingang {
  id: string;
  name: string;
  path: string;
  size: number;
  mimeType: string | null;
}


const mb = (bytes: number) => `${(bytes / 1048576).toFixed(1)} MB`;

/** Nur PDFs liest der Server; das Zuordnen bestellt dafür das Lesen. */
const istPdf = (d: Eingang) => (d.mimeType ?? "").includes("pdf") || /\.pdf$/i.test(d.name);

/**
 * Der Eingangskorb.
 *
 * Grosse Scans legt man über den mit dem Rechner synchronisierten
 * SharePoint-Ordner ab statt über den Browser; hier werden sie einer Quelle
 * zugeordnet und wandern dabei in die Quellensammlung. Gesucht wird in der
 * ganzen Bibliothek ausserhalb der Quellensammlung, nicht nur im Ordner
 * „Posteingang“.
 */
function Posteingang() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const kategorien = useKategorien();

  const { data, isLoading, isFetching, error, refetch, dataUpdatedAt } = useQuery({
    queryKey: quellenSchluessel.eingangskorb(),
    queryFn: () => invokeFunction<{ ordner: string; dateien: Eingang[] }>("sharepoint-files", { body: { action: "inbox" } }),
  });

  // Auch Quellen, die auf eine verlorene Datei zeigen: Gerade die warten auf
  // Nachschub aus dem Korb.
  const { data: ohneDatei = [], error: quellenFehler } = useQuery({
    queryKey: quellenSchluessel.ohneSharePointDatei(),
    queryFn: ladeQuellenOhneSharePointDatei,
  });

  const dateien = data?.dateien ?? [];
  // Wessen Datei verloren ging, steht oben: Danach sucht man hier zuerst.
  const fehlende = ohneDatei.filter((q) => q.file_missing);
  const leere = ohneDatei.filter((q) => !q.file_missing);

  const [wahl, setWahl] = useState<Record<string, string>>({});
  const [laeuft, setLaeuft] = useState(false);
  const [erledigt, setErledigt] = useState(0);
  const [fehler, setFehler] = useState<string[]>([]);

  const gewaehlt = dateien.filter((d) => wahl[d.id]).length;

  /**
   * Führt alle getroffenen Zuordnungen aus – nacheinander, weil Graph
   * gleichzeitige Anfragen, die denselben Ordner anlegen, ablehnt. Was
   * scheitert, hält den Rest nicht auf.
   */
  const zuordnen = async () => {
    const offen = dateien.filter((d) => wahl[d.id]);
    if (offen.length === 0) return;
    setLaeuft(true);
    setErledigt(0);
    setFehler([]);
    const gescheitert: string[] = [];
    const geschafft: string[] = [];

    for (const [i, datei] of offen.entries()) {
      const ziel = wahl[datei.id];
      try {
        await invokeFunction("sharepoint-files", {
          body: ziel.startsWith("neu:")
            ? { action: "claim", driveItemId: datei.id, epoch: ziel.slice(4), title: datei.name }
            : { action: "claim", driveItemId: datei.id, sourceId: ziel },
        });
        geschafft.push(datei.id);
      } catch (err) {
        gescheitert.push(`${datei.name}: ${(err as Error).message}`);
      }
      setErledigt(i + 1);
    }

    // Nur die erledigten aus der Auswahl nehmen – was scheiterte, bleibt
    // eingestellt, damit man es gleich noch einmal versuchen kann.
    setWahl((w) => {
      const rest = { ...w };
      for (const id of geschafft) delete rest[id];
      return rest;
    });
    setFehler(gescheitert);
    setLaeuft(false);
    if (geschafft.length > 0) {
      const pdfs = offen.filter((d) => geschafft.includes(d.id) && istPdf(d));
      // Das Zuordnen hat das Lesen schon bestellt; so beginnt es gleich.
      if (pdfs.length > 0) auftragAnstossen();
      toast({
        title: geschafft.length === 1 ? "Eine Datei zugeordnet" : `${geschafft.length} Dateien zugeordnet`,
        description: pdfs.length > 0 ? "Den Text für die Suche liest der Server in den nächsten Minuten." : undefined,
      });
    }
    refetch();
    queryClient.invalidateQueries({ queryKey: quellenSchluessel.ohneDatei() });
    queryClient.invalidateQueries({ queryKey: quellenSchluessel.quellen() });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">Eingangskorb</h3>
        {/* SharePoint meldet nicht von sich aus, wenn jemand etwas in den
            Ordner legt. Gelesen wird beim Öffnen der Seite und beim Zurückkehren
            in den Tab – und hier, wenn man gerade etwas hineingezogen hat. */}
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {dataUpdatedAt > 0 && (
            <span>
              Stand {new Date(dataUpdatedAt).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr
            </span>
          )}
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching || laeuft}>
            <RefreshCw size={14} className={`mr-1 ${isFetching ? "animate-spin" : ""}`} /> Neu einlesen
          </Button>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Dateien, die in SharePoint liegen, aber noch zu keiner Quelle gehören. Große Scans ziehst du am
        besten im Dateimanager deines Rechners (Explorer, Finder) in den Ordner „{data?.ordner ?? "Posteingang"}“ und ordnest sie dann hier einer Quelle zu.
        Was du dorthin legst, während diese Seite offen ist, holt „Neu einlesen“.
      </p>

      {isLoading && <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 size={15} className="animate-spin" /> Sehe nach …</p>}
      {error && <p className="text-sm text-destructive break-words">{(error as Error).message}</p>}
      {quellenFehler && (
        <p className="text-sm text-destructive break-words">
          Die Quellen ließen sich nicht laden: {(quellenFehler as Error).message}
        </p>
      )}
      {!isLoading && !error && dateien.length === 0 && (
        <p className="text-sm text-muted-foreground">Der Eingangskorb ist leer.</p>
      )}

      {dateien.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 sticky top-0 bg-background py-2 z-10">
          <Button onClick={zuordnen} disabled={gewaehlt === 0 || laeuft}>
            {laeuft && <Loader2 size={15} className="mr-1 animate-spin" />}
            {gewaehlt === 0
              ? "Nichts ausgewählt"
              : gewaehlt === 1 ? "Eine Datei zuordnen" : `${gewaehlt} Dateien zuordnen`}
          </Button>
          {laeuft && <span className="text-sm text-muted-foreground">{erledigt} von {gewaehlt}</span>}
        </div>
      )}

      {fehler.length > 0 && (
        <div className="text-sm space-y-1">
          {fehler.map((f) => <p key={f} className="text-destructive break-words">{f}</p>)}
        </div>
      )}

      <ul className="grid gap-2 lg:grid-cols-2">
        {dateien.map((d) => (
          <li key={d.id} className="rounded-lg border p-3 space-y-2 min-w-0">
            <p className="font-medium text-sm break-words">{d.name}</p>
            <p className="text-xs text-muted-foreground break-all">{mb(d.size)} · {d.path}</p>
            <select
              className="h-9 w-full block rounded-md border bg-background px-2 text-sm"
              aria-label={`Wohin gehört ${d.name}?`}
              value={wahl[d.id] ?? ""}
              disabled={laeuft}
              onChange={(e) => setWahl((w) => ({ ...w, [d.id]: e.target.value }))}
            >
              <option value="">Wohin gehört die Datei?</option>
              {fehlende.length > 0 && (
                <optgroup label="Quelle, deren Datei fehlt">
                  {fehlende.map((q) => <option key={q.id} value={q.id}>{q.title}</option>)}
                </optgroup>
              )}
              {leere.length > 0 && (
                <optgroup label="Quelle ohne Datei">
                  {leere.map((q) => <option key={q.id} value={q.id}>{q.title}</option>)}
                </optgroup>
              )}
              <optgroup label="Neue Quelle anlegen">
                {kategorien.map((k) => <option key={k.value} value={`neu:${k.value}`}>Neue Quelle in „{k.label}“</option>)}
              </optgroup>
            </select>
          </li>
        ))}
      </ul>
    </div>
  );
}
