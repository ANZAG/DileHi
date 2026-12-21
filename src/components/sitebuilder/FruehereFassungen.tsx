import { useQuery } from "@tanstack/react-query";
import type { Data } from "@puckeditor/core";
import { format, parseISO } from "date-fns";
import { Button } from "@/components/ui/button";
import { websiteSchluessel } from "@/daten/website";
import { ladeFassungen, type SitePage } from "@/daten/seiten";

const zeitpunkt = (iso: string) => format(parseISO(iso), "dd.MM.yyyy, HH:mm");

/**
 * Liste der früheren Stände einer Seite, aus der man einen als Entwurf
 * zurückholt. Oben steht der Stand, der gerade online ist – so lässt sich
 * auch ein verkorkster Entwurf verwerfen.
 */
export function FruehereFassungen({ seite, beschaeftigt, onUebernehmen, onSchliessen }: {
  seite: SitePage;
  beschaeftigt: boolean;
  onUebernehmen: (inhalt: Data) => void;
  onSchliessen: () => void;
}) {
  const { data: fassungen = [], isLoading } = useQuery({
    queryKey: websiteSchluessel.fassungen(seite.id),
    queryFn: () => ladeFassungen(seite.id),
  });

  const zeilen: { schluessel: string; text: string; inhalt: Data }[] = [];
  if (seite.content) {
    zeilen.push({
      schluessel: "jetzt",
      text: seite.is_published && seite.published_at
        ? `Jetzt online, seit ${zeitpunkt(seite.published_at)}`
        : "Zuletzt veröffentlicht",
      inhalt: seite.content,
    });
  }
  for (const f of fassungen) {
    zeilen.push({
      schluessel: f.id,
      text: `Online vom ${zeitpunkt(f.valid_from)} bis ${zeitpunkt(f.created_at)}`,
      inhalt: f.content,
    });
  }

  return (
    <div className="rounded-lg border bg-card p-3 space-y-2">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-muted-foreground max-w-prose">
          Übernehmen ersetzt deinen jetzigen Entwurf. Online ändert sich erst etwas, wenn du danach veröffentlichst.
        </p>
        <Button variant="ghost" size="sm" onClick={onSchliessen}>Schließen</Button>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Lade frühere Fassungen …</p>
      ) : zeilen.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Noch nichts da. Sobald du Änderungen veröffentlichst, steht hier die Fassung davor.
        </p>
      ) : (
        <ul className="divide-y max-h-64 overflow-y-auto">
          {zeilen.map((z) => (
            <li key={z.schluessel} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="text-sm">{z.text}</span>
              <Button
                variant="outline"
                size="sm"
                disabled={beschaeftigt}
                onClick={() => onUebernehmen(z.inhalt)}
              >
                Als Entwurf übernehmen
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
