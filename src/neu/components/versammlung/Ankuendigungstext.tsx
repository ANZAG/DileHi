import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Paperclip, Send, Upload } from "lucide-react";
import MarkdownContent from "@/components/markdown/MarkdownContent";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { legeDateiMitEintragAb } from "@/daten/ablage";
import { ankuendigungSchluessel, legeAntwortAn, trageAnhangEin, type Ankuendigung, type Antwort } from "@/daten/ankuendigungen";
import { useAuth } from "@/hooks/useAuth";
import { useDateiOeffnen } from "@/hooks/useDateiOeffnen";
import { useToast } from "@/hooks/use-toast";
import { sichererName } from "@/lib/dateiname";
import { zeitpunktDe } from "@/lib/datum";

/** Text, Anhänge und Antworten einer Ankündigung; steht oben am Termin und unten in der Liste gleich da. */
export function Ankuendigungstext({ ankuendigung: a, antworten, name, onLoeschen }: {
  ankuendigung: Ankuendigung;
  antworten: Antwort[];
  name: (userId: string) => string;
  onLoeschen: () => void;
}) {
  const { user, hasPermission } = useAuth();
  const moderiert = hasPermission("announcements.moderate");
  const { toast } = useToast();
  const oeffneDatei = useDateiOeffnen();
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [loescht, setLoescht] = useState(false);

  const antworte = useMutation({
    mutationFn: () => legeAntwortAn({ announcement_id: a.id, content: text.trim(), created_by: user!.id }),
    onSuccess: () => {
      setText("");
      return qc.invalidateQueries({ queryKey: ankuendigungSchluessel.antworten() });
    },
    meta: { fehler: "Nicht gesendet" },
  });
  const haengeAn = useMutation({
    mutationFn: (datei: File) => {
      const pfad = `announcements/${a.id}/${Date.now()}_${sichererName(datei.name)}`;
      return legeDateiMitEintragAb("internal-files", pfad, datei, () =>
        trageAnhangEin({ announcement_id: a.id, name: datei.name, storage_path: pfad }));
    },
    onSuccess: () => {
      toast({ variant: "erfolg", title: "Datei hochgeladen" });
      return qc.invalidateQueries({ queryKey: ankuendigungSchluessel.liste() });
    },
    meta: { fehler: "Nicht hochgeladen" },
  });

  return (
    <div id={`ankuendigung-${a.id}`} className="px-5 pb-5 space-y-4">
      <MarkdownContent content={a.content} />

      {a.announcement_files.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {a.announcement_files.map((f) => (
            <button key={f.id} type="button" onClick={() => void oeffneDatei("internal-files", f.storage_path)} className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
              <Paperclip size={12} aria-hidden /> {f.name}
            </button>
          ))}
        </div>
      )}

      {moderiert && (
        <label className="inline-flex items-center gap-1.5 rounded-sm text-xs text-muted-foreground hover:text-foreground cursor-pointer focus-within:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
          <Upload size={14} aria-hidden />
          {haengeAn.isPending ? "Wird hochgeladen…" : "Datei anhängen"}
          <input type="file" className="sr-only" disabled={haengeAn.isPending} onChange={(e) => {
            const datei = e.target.files?.[0];
            if (datei) haengeAn.mutate(datei);
            e.target.value = "";
          }} />
        </label>
      )}

      {antworten.length > 0 && (
        <div className="space-y-2 border-t pt-3">
          {antworten.map((antwort) => (
            <div key={antwort.id} className="pl-3 border-l-2 border-primary/20">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium">{name(antwort.created_by)}</span>
                <span className="text-xs text-muted-foreground">{zeitpunktDe(antwort.created_at)}</span>
              </div>
              <p className="text-sm text-muted-foreground mt-0.5">{antwort.content}</p>
            </div>
          ))}
        </div>
      )}

      <form className="flex gap-2 pt-1" onSubmit={(e) => { e.preventDefault(); if (text.trim()) antworte.mutate(); }}>
        <input placeholder="Antwort schreiben…" aria-label={`Auf „${a.title}“ antworten`} value={text} onChange={(e) => setText(e.target.value)}
          className="flex-1 h-9 rounded-md border border-input bg-background px-3 text-sm" />
        <button type="submit" disabled={!text.trim() || antworte.isPending} aria-label="Antwort absenden" className="p-2 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
          <Send size={14} aria-hidden />
        </button>
      </form>

      {moderiert && (
        <div className="pt-3 border-t">
          {loescht ? (
            <Rueckfrage frage={`Ankündigung „${a.title}“ wirklich löschen?`} hinweis="Antworten und Anhänge gehen mit." onBestaetigen={() => { setLoescht(false); onLoeschen(); }} onAbbrechen={() => setLoescht(false)} />
          ) : (
            <div className="flex justify-end">
              <button type="button" onClick={() => setLoescht(true)} className="px-3 py-1.5 text-xs rounded-md border text-destructive hover:bg-destructive/10">Ankündigung löschen</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
