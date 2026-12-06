import { useQuery } from "@tanstack/react-query";
import { ladeLoeschprotokoll, ladeNamen, wahlSchluessel } from "@/daten/wahlen";
import { FileText } from "lucide-react";
import type { AuditLogEntry } from "@/components/elections/types";

const formatTimestamp = (iso: string) => {
  const d = new Date(iso);
  return d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }) +
    " " + d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", hour12: false });
};

/** Überschrift und Erklärung – auch dann, wenn noch nichts im Protokoll steht. */
const Rahmen = ({ children }: { children: React.ReactNode }) => (
  <div className="space-y-4">
    <div>
      <h2 className="font-serif text-lg font-semibold">Gelöschte Abstimmungen</h2>
      <p className="text-sm text-muted-foreground max-w-prose mt-1">
        Wird eine abgeschlossene Abstimmung gelöscht, bleibt ihr Ergebnis hier stehen – mit Datum und wer sie gelöscht hat. So lässt sich später belegen, wie abgestimmt wurde.
      </p>
    </div>
    {children}
  </div>
);

const AuditLogPanel = () => {
  const { data: entries = [], isLoading } = useQuery({
    queryKey: wahlSchluessel.loeschprotokoll(),
    queryFn: (): Promise<AuditLogEntry[]> => ladeLoeschprotokoll(),
  });

  const { data: profiles = [] } = useQuery({
    queryKey: wahlSchluessel.namen(),
    queryFn: ladeNamen,
  });

  const getDisplayName = (userId: string) =>
    profiles.find((p) => p.id === userId)?.display_name || "Unbekannt";

  if (isLoading) {
    return <Rahmen><p className="text-center text-muted-foreground py-12">Laden …</p></Rahmen>;
  }

  if (entries.length === 0) {
    return (
      <Rahmen>
        <p className="text-center text-muted-foreground py-12">
          Es wurde noch keine Abstimmung gelöscht.
        </p>
      </Rahmen>
    );
  }

  return (
    <Rahmen>
      {entries.map((entry) => {
        const snapshot = entry.result_snapshot as Array<{ candidate: string; votes: number }> | null;
        return (
          <div key={entry.id} className="p-4 rounded-lg border">
            <div className="flex items-start gap-3">
              <FileText size={18} className="text-muted-foreground mt-0.5" />
              <div className="flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-serif font-semibold">{entry.election_title}</h3>
                  {entry.group_title && (
                    <span className="text-xs px-2 py-0.5 rounded bg-muted text-muted-foreground">{entry.group_title}</span>
                  )}
                </div>
                {entry.election_description && (
                  <p className="text-sm text-muted-foreground mt-1">{entry.election_description}</p>
                )}
                <p className="text-xs text-muted-foreground mt-2">
                  Gelöscht von <strong>{getDisplayName(entry.deleted_by)}</strong> am {formatTimestamp(entry.deleted_at)}
                </p>
                {snapshot && snapshot.length > 0 && (
                  <div className="mt-3 space-y-1">
                    <p className="text-xs font-medium">
                    Ergebnis ({entry.total_votes ?? 0} {entry.total_votes === 1 ? "Stimme" : "Stimmen"}):
                  </p>
                    {snapshot.map((r, i) => (
                      <div key={i} className="flex items-center gap-2 text-sm">
                        <span className="w-32 truncate">{r.candidate}</span>
                        <span className="font-medium">{r.votes} {r.votes === 1 ? "Stimme" : "Stimmen"}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </Rahmen>
  );
};

export default AuditLogPanel;
